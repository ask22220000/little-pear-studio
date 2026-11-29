import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import Cloudflare from 'cloudflare';
dotenv.config();
const app = express();
const PORT = Number(process.env.PORT || 3001);
app.use(cors());
app.use(express.json({ limit: '25mb' }));
function resolveCredentials(req) {
    const headerAccountId = req.header('x-cf-account-id')?.trim();
    const headerApiToken = req.header('x-cf-api-token')?.trim();
    const accountId = headerAccountId || process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || '';
    const apiToken = headerApiToken || process.env.CLOUDFLARE_API_TOKEN?.trim() || '';
    return { accountId, apiToken };
}
function stripDataUrlPrefix(dataUrl) {
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    return Buffer.from(base64, 'base64');
}
function detectImageMime(base64) {
    if (base64.startsWith('iVBORw0KGgo'))
        return 'image/png';
    if (base64.startsWith('/9j/'))
        return 'image/jpeg';
    if (base64.startsWith('UklGR'))
        return 'image/webp';
    return 'image/png';
}
async function extractImageDataUrlFromResponse(rawResponse) {
    const contentType = rawResponse.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
        const json = (await rawResponse.json());
        if (json.success === false) {
            const msg = json.errors?.map((e) => e.message).filter(Boolean).join('; ');
            throw new Error(msg || 'Cloudflare Workers AI returned an error');
        }
        const b64 = json.result?.image;
        if (!b64) {
            throw new Error('Cloudflare Workers AI response did not include an image payload');
        }
        const mime = detectImageMime(b64);
        return `data:${mime};base64,${b64}`;
    }
    const arrayBuffer = await rawResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length === 0) {
        throw new Error('Empty binary image returned from Cloudflare Workers AI');
    }
    const b64 = buffer.toString('base64');
    const mime = contentType.startsWith('image/') ? contentType.split(';')[0] : detectImageMime(b64);
    return `data:${mime};base64,${b64}`;
}
function createLuxuryDemoSvgDataUrl(prompt, subtitle, seed, isEdit = false) {
    const hueShift = (seed % 30) - 10;
    const safePrompt = prompt
        .replace(/[<>&"']/g, '')
        .slice(0, 62);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 768 768">
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="70%">
      <stop offset="0%" stop-color="#1E1B14"/>
      <stop offset="55%" stop-color="#0A0B10"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF2C6"/>
      <stop offset="45%" stop-color="#D4AF37"/>
      <stop offset="100%" stop-color="#7C5A16"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="hsl(${42 + hueShift}, 72%, 52%)" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="hsl(${160 + hueShift}, 65%, 42%)" stop-opacity="0.18"/>
    </linearGradient>
  </defs>
  <rect width="768" height="768" fill="url(#bg)"/>
  <circle cx="384" cy="360" r="245" fill="url(#accent)"/>
  <g stroke="url(#gold)" fill="none" opacity="0.82">
    <polygon points="384,128 564,250 510,468 258,468 204,250" stroke-width="2.2"/>
    <polygon points="384,174 516,272 474,432 294,432 252,272" stroke-width="1.2" opacity="0.65"/>
    <circle cx="384" cy="336" r="198" stroke-width="1" stroke-dasharray="6 8"/>
    <circle cx="384" cy="336" r="112" stroke-width="2"/>
  </g>
  <rect x="44" y="44" width="680" height="680" rx="28" fill="none" stroke="url(#gold)" stroke-opacity="0.28" stroke-width="1.5"/>
  <text x="384" y="555" text-anchor="middle" fill="#F8E7B2" font-family="Georgia, serif" font-size="24" letter-spacing="6">AURUM ATELIER • ${isEdit ? 'EDIT PREVIEW' : 'DEMO PREVIEW'}</text>
  <text x="384" y="598" text-anchor="middle" fill="#CFC8BA" font-family="sans-serif" font-size="15">${safePrompt}</text>
  <text x="384" y="642" text-anchor="middle" fill="#9E7B2F" font-family="sans-serif" font-size="13">${subtitle}</text>
</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}
app.get('/api/status', (_req, res) => {
    const hasEnv = Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim());
    res.json({
        configured: hasEnv,
        hasEnvCredentials: hasEnv,
        freeTierInfo: 'Cloudflare Workers AI Free Tier (10,000 Neurons/day, no card required)',
    });
});
app.post('/api/config', (req, res) => {
    const { accountId, apiToken } = req.body;
    if (!accountId?.trim() || !apiToken?.trim()) {
        return res.status(400).json({ error: 'Both accountId and apiToken are required.' });
    }
    try {
        const envPath = path.resolve(process.cwd(), '.env');
        const envContent = [
            `CLOUDFLARE_ACCOUNT_ID=${accountId.trim()}`,
            `CLOUDFLARE_API_TOKEN=${apiToken.trim()}`,
            `PORT=${PORT}`,
            '',
        ].join('\n');
        fs.writeFileSync(envPath, envContent, 'utf8');
        process.env.CLOUDFLARE_ACCOUNT_ID = accountId.trim();
        process.env.CLOUDFLARE_API_TOKEN = apiToken.trim();
        return res.json({ saved: true });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || 'Could not write .env file' });
    }
});
app.post('/api/enhance', async (req, res) => {
    const { prompt, styleHint } = req.body;
    if (!prompt?.trim()) {
        return res.status(400).json({ error: 'Prompt is required' });
    }
    const { accountId, apiToken } = resolveCredentials(req);
    if (!accountId || !apiToken) {
        // Intelligent local fallback refinement when running without keys
        const refined = `${prompt.trim()}${styleHint ? `, ${styleHint}` : ', cinematic studio lighting, ultra-detailed 8k luxury aesthetic'}`;
        return res.json({ enhancedPrompt: refined, isDemo: true });
    }
    try {
        const client = new Cloudflare({ apiToken });
        const result = (await client.ai.run('@cf/meta/llama-3.1-8b-instruct', {
            account_id: accountId,
            messages: [
                {
                    role: 'system',
                    content: 'You are a world-class luxury creative director. Translate any non-English prompt into English and expand it into a vivid, concise single-paragraph image generation prompt (under 65 words) emphasizing lighting, materials, camera lens, and composition. Output ONLY the final prompt text with no quotes or preamble.',
                },
                {
                    role: 'user',
                    content: `Original prompt: ${prompt.trim()}\nAesthetic hint: ${styleHint || 'High luxury editorial'}`,
                },
            ],
            max_tokens: 140,
            temperature: 0.7,
        }));
        const enhancedPrompt = result?.response?.trim() || prompt.trim();
        return res.json({ enhancedPrompt, isDemo: false });
    }
    catch (err) {
        return res.status(500).json({
            error: err?.message || 'Failed to enhance prompt with Cloudflare Workers AI',
        });
    }
});
app.post('/api/generate', async (req, res) => {
    const { prompt, negativePrompt, model = '@cf/black-forest-labs/flux-1-schnell', steps = 6, seed, } = req.body;
    if (!prompt?.trim()) {
        return res.status(400).json({ error: 'Prompt is required' });
    }
    const { accountId, apiToken } = resolveCredentials(req);
    if (!accountId || !apiToken) {
        return res.json({
            imageDataUrl: createLuxuryDemoSvgDataUrl(prompt, 'Connect your free Cloudflare Workers AI key for real FLUX.1 / SDXL rendering', seed || 42, false),
            model,
            usedPrompt: prompt,
            isDemo: true,
        });
    }
    try {
        const client = new Cloudflare({ apiToken });
        const params = {
            account_id: accountId,
            prompt: prompt.trim(),
            num_steps: Math.min(Math.max(Number(steps) || 6, 4), 20),
            ...(seed !== undefined ? { seed: Number(seed) } : {}),
            ...(negativePrompt?.trim() && !model.includes('flux-1-schnell')
                ? { negative_prompt: negativePrompt.trim() }
                : {}),
        };
        const rawResponse = await client.ai.run(model, params).asResponse();
        if (!rawResponse.ok) {
            const errText = await rawResponse.text();
            throw new Error(`Cloudflare AI error (${rawResponse.status}): ${errText}`);
        }
        const imageDataUrl = await extractImageDataUrlFromResponse(rawResponse);
        return res.json({
            imageDataUrl,
            model,
            usedPrompt: prompt.trim(),
            isDemo: false,
        });
    }
    catch (err) {
        return res.status(500).json({
            error: err?.message || 'Cloudflare AI image generation failed',
        });
    }
});
app.post('/api/edit', async (req, res) => {
    const { prompt, negativePrompt, editType = 'img2img', imageDataUrl, maskDataUrl, strength = 0.72, guidance = 7.5, steps = 20, seed, } = req.body;
    if (!prompt?.trim() || !imageDataUrl) {
        return res.status(400).json({ error: 'Prompt and source image are required' });
    }
    const model = editType === 'inpainting'
        ? '@cf/runwayml/stable-diffusion-v1-5-inpainting'
        : '@cf/runwayml/stable-diffusion-v1-5-img2img';
    const { accountId, apiToken } = resolveCredentials(req);
    if (!accountId || !apiToken) {
        return res.json({
            imageDataUrl: createLuxuryDemoSvgDataUrl(prompt, 'Connect your free Cloudflare key for real Img2Img & Inpainting', seed || 77, true),
            model,
            usedPrompt: prompt,
            isDemo: true,
        });
    }
    try {
        const client = new Cloudflare({ apiToken });
        const imgBuffer = stripDataUrlPrefix(imageDataUrl);
        const imageBytes = Array.from(imgBuffer);
        const params = {
            account_id: accountId,
            prompt: prompt.trim(),
            image: imageBytes,
            strength: Number(strength),
            guidance: Number(guidance),
            num_steps: Math.min(Math.max(Number(steps) || 20, 4), 20),
            ...(negativePrompt?.trim() ? { negative_prompt: negativePrompt.trim() } : {}),
            ...(seed !== undefined ? { seed: Number(seed) } : {}),
        };
        if (editType === 'inpainting') {
            if (!maskDataUrl) {
                return res.status(400).json({ error: 'Mask image is required for inpainting' });
            }
            const maskBuffer = stripDataUrlPrefix(maskDataUrl);
            params.mask = Array.from(maskBuffer);
        }
        const rawResponse = await client.ai.run(model, params).asResponse();
        if (!rawResponse.ok) {
            const errText = await rawResponse.text();
            throw new Error(`Cloudflare AI error (${rawResponse.status}): ${errText}`);
        }
        const editedImageDataUrl = await extractImageDataUrlFromResponse(rawResponse);
        return res.json({
            imageDataUrl: editedImageDataUrl,
            model,
            usedPrompt: prompt.trim(),
            isDemo: false,
        });
    }
    catch (err) {
        return res.status(500).json({
            error: err?.message || 'Cloudflare AI image editing failed',
        });
    }
});
// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
    });
}
app.listen(PORT, () => {
    console.log(`AURUM ATELIER API server running on http://localhost:${PORT}`);
});
