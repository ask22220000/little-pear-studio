import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import Cloudflare from 'cloudflare';
import { getSessionIfExists, registerAuthRoutes } from './auth.js';

dns.setDefaultResultOrder('ipv4first');
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
registerAuthRoutes(app);

interface AccountCreds {
  accountId: string;
  apiToken: string;
}

const accountCooldownUntil = new Map<string, number>();
let poolCursor = 0;

/**
 * Loads all backend Cloudflare accounts from .env / process.env for seamless rotation.
 * Supports:
 * - CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN
 * - CLOUDFLARE_ACCOUNT_ID_2..N / CLOUDFLARE_API_TOKEN_2..N
 * - CLOUDFLARE_ACCOUNTS (comma-separated "accountId:apiToken" or JSON array)
 */
function getAccountPool(): AccountCreds[] {
  const pool: AccountCreds[] = [];
  const seen = new Set<string>();

  const pushUnique = (accountId?: string, apiToken?: string) => {
    const id = accountId?.trim() || '';
    const token = apiToken?.trim() || '';
    if (!id || !token) return;
    const key = `${id}:${token}`;
    if (seen.has(key)) return;
    seen.add(key);
    pool.push({ accountId: id, apiToken: token });
  };

  pushUnique(process.env.CLOUDFLARE_ACCOUNT_ID, process.env.CLOUDFLARE_API_TOKEN);

  for (let i = 1; i <= 20; i++) {
    pushUnique(
      process.env[`CLOUDFLARE_ACCOUNT_ID_${i}`],
      process.env[`CLOUDFLARE_API_TOKEN_${i}`]
    );
  }

  const rawList = process.env.CLOUDFLARE_ACCOUNTS?.trim();
  if (rawList) {
    if (rawList.startsWith('[')) {
      try {
        const parsed = JSON.parse(rawList) as Array<{ accountId?: string; apiToken?: string }>;
        for (const item of parsed) {
          pushUnique(item.accountId, item.apiToken);
        }
      } catch {
        // Ignore malformed JSON list
      }
    } else {
      for (const entry of rawList.split(/[,;\n]+/)) {
        const [id, token] = entry.split(':');
        pushUnique(id, token);
      }
    }
  }

  return pool;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  const status = err instanceof HttpError ? err.status : 0;
  return status === 429 || msg.includes('429') || msg.includes('4006') || msg.toLowerCase().includes('neurons');
}

/**
 * Executes an operation using the logged-in user's own connected Cloudflare OAuth account first
 * (giving them their personal daily free credits), falling back to the backend pool if needed.
 */
async function executeWithSessionOrPool<T>(
  req: express.Request,
  operation: (client: Cloudflare, accountId: string) => Promise<T>
): Promise<T> {
  const session = getSessionIfExists(req);
  const userCf = session?.cloudflare;

  if (userCf?.accessToken && userCf.accountId) {
    const userClient = new Cloudflare({ apiToken: userCf.accessToken });
    try {
      return await operation(userClient, userCf.accountId);
    } catch (err: unknown) {
      // If user's personal quota is reached and shared pool has other accounts, fall back cleanly
      if (isQuotaError(err) && getAccountPool().length > 0) {
        return executeWithAccountPool(operation);
      }
      throw err;
    }
  }

  return executeWithAccountPool(operation);
}

/**
 * Executes an operation using available accounts in the pool, automatically rotating
 * to the next account on 429/quota limits without interrupting the user.
 */
async function executeWithAccountPool<T>(
  operation: (client: Cloudflare, accountId: string) => Promise<T>
): Promise<T> {
  const pool = getAccountPool();
  if (pool.length === 0) {
    throw new HttpError(500, 'No AI engine accounts configured');
  }

  const now = Date.now();
  // Rotate starting index for balanced usage, preferring non-cooled accounts
  const rotated = [...pool.slice(poolCursor % pool.length), ...pool.slice(0, poolCursor % pool.length)];
  const ready = rotated.filter((acc) => (accountCooldownUntil.get(acc.accountId) || 0) <= now);
  const candidates = ready.length > 0 ? ready : rotated;

  let lastQuotaErr: unknown = null;
  for (const creds of candidates) {
    const client = new Cloudflare({ apiToken: creds.apiToken });
    try {
      const result = await operation(client, creds.accountId);
      accountCooldownUntil.delete(creds.accountId);
      poolCursor = (pool.indexOf(creds) + 1) % pool.length;
      return result;
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        // Put exhausted account on cooldown (until next UTC midnight or 6h) and switch seamlessly
        accountCooldownUntil.set(creds.accountId, now + 6 * 60 * 60 * 1000);
        lastQuotaErr = err;
        continue;
      }
      throw err;
    }
  }

  throw lastQuotaErr || new HttpError(429, 'تم استفادة الحصة اليومية المجانية. تتجدد تلقائياً كل 24 ساعة.');
}

type GenerationEngine =
  | '@cf/black-forest-labs/flux-2-klein-9b'
  | '@cf/black-forest-labs/flux-2-klein-4b'
  | '@cf/leonardo/lucid-origin'
  | '@cf/leonardo/phoenix-1.0';

function clampResolution(val: unknown, fallback: number): number {
  const n = Math.round(Number(val) || fallback);
  return Math.min(2048, Math.max(512, n));
}

/**
 * Intelligently routes high-resolution generation requests to the optimal live model:
 * - Realistic photography, humans, complex multi-object spatial scenes -> FLUX.2 Klein 9B
 * - Painterly / classical / surreal art -> Leonardo Phoenix 1.0
 * - Sleek 3D renders / luxury product / architecture -> Leonardo Lucid Origin
 */
function selectOptimalImageModel(prompt: string, styleId?: string): GenerationEngine {
  const normalized = prompt.toLowerCase();

  const photorealKeywords = [
    'واقعية',
    'واقعي',
    'حقيقية',
    'حقيقي',
    'بنت',
    'فتاة',
    'امرأة',
    'رجل',
    'شخص',
    'شاطئ',
    'ملابس',
    'قطعتين',
    'photorealistic',
    'realistic',
    'real photo',
    'candid',
    'woman',
    'girl',
    'man',
    'beach',
    'ship',
    'birds',
  ];
  if (!styleId || photorealKeywords.some((kw) => normalized.includes(kw))) {
    return '@cf/black-forest-labs/flux-2-klein-9b';
  }

  const artisticKeywords = [
    'painting',
    'oil',
    'watercolor',
    'renaissance',
    'surreal',
    'impressionist',
    'لوحة',
    'زيتي',
    'مائي',
    'سريالي',
    'رسم',
    'فني',
  ];
  if (
    styleId === 'emerald-velvet' ||
    artisticKeywords.some((kw) => normalized.includes(kw))
  ) {
    return '@cf/leonardo/phoenix-1.0';
  }

  return '@cf/leonardo/lucid-origin';
}

/**
 * Builds model-accurate payload (FormData for FLUX.2, JSON for Leonardo models).
 */
function buildGenerationPayload(
  model: GenerationEngine,
  prompt: string,
  opts: { width: number; height: number; steps: number; seed?: number; negativePrompt?: string }
): Record<string, unknown> | FormData {
  if (
    model === '@cf/black-forest-labs/flux-2-klein-9b' ||
    model === '@cf/black-forest-labs/flux-2-klein-4b'
  ) {
    const form = new FormData();
    form.append('prompt', prompt);
    form.append('width', String(opts.width));
    form.append('height', String(opts.height));
    return form;
  }

  if (model === '@cf/leonardo/phoenix-1.0') {
    return {
      prompt,
      guidance: 7.5,
      num_steps: 28,
      width: opts.width,
      height: opts.height,
      ...(opts.seed !== undefined ? { seed: Math.max(0, Math.round(opts.seed)) } : {}),
      ...(opts.negativePrompt?.trim() ? { negative_prompt: opts.negativePrompt.trim() } : {}),
    };
  }

  // @cf/leonardo/lucid-origin
  return {
    prompt,
    guidance: 7.5,
    num_steps: Math.min(40, Math.max(18, Math.round(opts.steps * 3))),
    width: opts.width,
    height: opts.height,
    ...(opts.seed !== undefined ? { seed: Math.max(0, Math.round(opts.seed)) } : {}),
  };
}

/**
 * Executes a Workers AI model via the official `cloudflare` SDK without percent-encoding
 * model path slashes (`@cf/...`) that `client.ai.run` encodes as `%2F`.
 */
class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function formatUserFriendlyError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || '');
  const status = err instanceof HttpError ? err.status : raw.includes('429') ? 429 : 500;

  if (status === 429 || raw.includes('4006') || raw.toLowerCase().includes('neurons')) {
    return {
      status: 429,
      message:
        'تم استفادة الحصة اليومية المجانية للذكاء الاصطناعي. تتجدد تلقائياً كل 24 ساعة. يرجى المحاولة لاحقاً.',
    };
  }

  return {
    status,
    message: 'تعذّر إتمام المعالجة حالياً. يرجى المحاولة مرة أخرى.',
  };
}

async function runWorkersAIRaw(
  client: Cloudflare,
  accountId: string,
  modelName: string,
  body: Record<string, unknown> | FormData
): Promise<Response> {
  const rawResponse = await client
    .post(`/accounts/${accountId}/ai/run/${modelName}`, { body })
    .asResponse();
  if (!rawResponse.ok) {
    const errText = await rawResponse.text();
    throw new HttpError(rawResponse.status, `AI engine error (${rawResponse.status}): ${errText}`);
  }
  return rawResponse;
}

async function runWorkersAIText(
  client: Cloudflare,
  accountId: string,
  modelName: string,
  body: Record<string, unknown>
): Promise<string> {
  const rawResponse = await runWorkersAIRaw(client, accountId, modelName, body);
  const json = (await rawResponse.json()) as {
    success?: boolean;
    result?: { response?: string };
  };
  return json.result?.response?.trim() || '';
}

function stripDataUrlPrefix(dataUrl: string): Buffer {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  return Buffer.from(base64, 'base64');
}

function detectImageMime(base64: string): string {
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (base64.startsWith('UklGR')) return 'image/webp';
  return 'image/png';
}

async function extractImageDataUrlFromResponse(rawResponse: Response): Promise<string> {
  const contentType = rawResponse.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const json = (await rawResponse.json()) as {
      success?: boolean;
      result?: { image?: string };
      errors?: Array<{ message?: string }>;
    };

    if (json.success === false) {
      const msg = json.errors?.map((e) => e.message).filter(Boolean).join('; ');
      throw new Error(msg || 'AI image synthesis returned an error');
    }

    const b64 = json.result?.image;
    if (!b64) {
      throw new Error('AI response did not include an image payload');
    }
    const mime = detectImageMime(b64);
    return `data:${mime};base64,${b64}`;
  }

  const arrayBuffer = await rawResponse.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (buffer.length === 0) {
    throw new Error('Empty binary image returned from AI engine');
  }
  const b64 = buffer.toString('base64');
  const mime = contentType.startsWith('image/') ? contentType.split(';')[0] : detectImageMime(b64);
  return `data:${mime};base64,${b64}`;
}

function createLuxuryDemoSvgDataUrl(
  prompt: string,
  subtitle: string,
  seed: number,
  isEdit = false
): string {
  const hueShift = (seed % 24) - 12;
  const safePrompt = prompt.replace(/[<>&"']/g, '').slice(0, 56);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 768 768">
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="70%">
      <stop offset="0%" stop-color="#0E1A2E"/>
      <stop offset="55%" stop-color="#070B14"/>
      <stop offset="100%" stop-color="#04060A"/>
    </radialGradient>
    <linearGradient id="neon" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E0F7FF"/>
      <stop offset="45%" stop-color="#00E5FF"/>
      <stop offset="100%" stop-color="#2563EB"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="hsl(${192 + hueShift}, 95%, 52%)" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="hsl(${222 + hueShift}, 85%, 56%)" stop-opacity="0.22"/>
    </linearGradient>
  </defs>
  <rect width="768" height="768" fill="url(#bg)"/>
  <circle cx="384" cy="340" r="235" fill="url(#accent)"/>
  <g stroke="url(#neon)" fill="none" opacity="0.86">
    <polygon points="384,118 558,236 504,448 264,448 210,236" stroke-width="2.2"/>
    <polygon points="384,162 512,256 470,414 298,414 256,256" stroke-width="1.2" opacity="0.65"/>
    <circle cx="384" cy="318" r="192" stroke-width="1" stroke-dasharray="6 8"/>
    <circle cx="384" cy="318" r="108" stroke-width="2"/>
  </g>
  <rect x="44" y="44" width="680" height="680" rx="28" fill="none" stroke="url(#neon)" stroke-opacity="0.3" stroke-width="1.5"/>
  <text x="384" y="545" text-anchor="middle" fill="#BAE6FD" font-family="sans-serif" font-size="24" letter-spacing="6">LITTLE PEAR • ${isEdit ? 'EDIT PREVIEW' : 'STUDIO PREVIEW'}</text>
  <text x="384" y="592" text-anchor="middle" fill="#CBD5E1" font-family="sans-serif" font-size="15">${safePrompt}</text>
  <text x="384" y="636" text-anchor="middle" fill="#38BDF8" font-family="sans-serif" font-size="13">${subtitle}</text>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

async function translatePromptIfArabic(
  client: Cloudflare,
  accountId: string,
  text: string,
  instruction: string
): Promise<string> {
  if (!/[\u0600-\u06FF]/.test(text)) return text;
  try {
    const translated = await runWorkersAIText(
      client,
      accountId,
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      {
        messages: [
          { role: 'system', content: instruction },
          { role: 'user', content: text },
        ],
        max_tokens: 180,
        temperature: 0.35,
      }
    );
    return translated || text;
  } catch {
    try {
      const fallback = await runWorkersAIText(
        client,
        accountId,
        '@cf/meta/llama-3.1-8b-instruct',
        {
          messages: [
            { role: 'system', content: instruction },
            { role: 'user', content: text },
          ],
          max_tokens: 150,
          temperature: 0.4,
        }
      );
      return fallback || text;
    } catch {
      return text;
    }
  }
}

app.get('/api/status', (_req, res) => {
  const pool = getAccountPool();
  const now = Date.now();
  const activeAccounts = pool.filter((a) => (accountCooldownUntil.get(a.accountId) || 0) <= now).length;
  res.json({
    configured: pool.length > 0,
    poolSize: pool.length,
    activeAccounts,
  });
});

app.post('/api/enhance', async (req, res) => {
  const { prompt, styleHint } = req.body as { prompt?: string; styleHint?: string };
  if (!prompt?.trim()) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  const session = getSessionIfExists(req);
  const hasUserCf = Boolean(session?.cloudflare?.accessToken);
  const pool = getAccountPool();
  if (!hasUserCf && pool.length === 0) {
    const refined = `${prompt.trim()}${
      styleHint ? `, ${styleHint}` : ', cinematic studio lighting, ultra-detailed 8k luxury aesthetic'
    }`;
    return res.json({ enhancedPrompt: refined, isDemo: true });
  }

  try {
    const enhanced = await executeWithSessionOrPool(req, (client, accountId) =>
      runWorkersAIText(client, accountId, '@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
        messages: [
          {
            role: 'system',
            content:
              'You are a literal visual prompt director. Translate any non-English prompt into precise English keeping EVERY single detail faithful: translate Arabic "بنت" or "فتاة" (unless explicitly "طفلة") as "a young adult woman in her early 20s", "ملابس بحر قطعتين" as "a two-piece beach swimsuit (bikini/tankini beachwear)", exact spatial positions, directions, wide-angle full framing so all foreground, background, and sky elements fit cleanly inside the frame. Never substitute shirts, skirts, or dresses for swimwear. Output ONLY the final English prompt under 110 words.',
          },
          {
            role: 'user',
            content: `Original prompt: ${prompt.trim()}\nAesthetic hint: ${styleHint || 'Strict natural realism'}`,
          },
        ],
        max_tokens: 180,
        temperature: 0.4,
      })
    );

    return res.json({ enhancedPrompt: enhanced || prompt.trim(), isDemo: false });
  } catch (err: unknown) {
    const friendly = formatUserFriendlyError(err);
    return res.status(friendly.status).json({ error: friendly.message });
  }
});

interface InputReference {
  dataUrl: string;
  role: string;
}

async function describeReferenceWithVision(
  client: Cloudflare,
  accountId: string,
  dataUrl: string,
  role: string
): Promise<string> {
  const q = `Describe the exact visual appearance of the ${role} shown in this image in one concise English phrase (colors, materials, shapes, style, and details, under 30 words).`;
  try {
    const rawResponse = await runWorkersAIRaw(
      client,
      accountId,
      '@cf/google/gemma-4-26b-a4b-it',
      {
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: q },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
        max_tokens: 75,
        temperature: 0.2,
      }
    );
    const json = (await rawResponse.json()) as {
      result?: { response?: string; choices?: Array<{ message?: { content?: string } }> };
    };
    return (
      json.result?.response?.trim() ||
      json.result?.choices?.[0]?.message?.content?.trim() ||
      ''
    );
  } catch {
    return '';
  }
}

/**
 * Prepares multi-reference image slots (up to 4 binary inputs for FLUX.2: input_image_0..3)
 * and extracts Vision-verified descriptions for any overflow 5th reference while enforcing
 * strict facial & identity preservation for person references.
 */
async function buildMultiReferenceBundle(
  client: Cloudflare,
  accountId: string,
  references: InputReference[],
  startingSlotIndex = 0
): Promise<{
  binarySlots: Array<{ slotName: string; buffer: Buffer; role: string; origNum: number }>;
  guidanceText: string;
}> {
  const cleanRefs = references
    .slice(0, 5)
    .map((r, i) => ({ ...r, origNum: i + 1 }))
    .filter((r) => Boolean(r.dataUrl));

  if (cleanRefs.length === 0) {
    return { binarySlots: [], guidanceText: '' };
  }

  // Prioritize 'person' references so facial identity always occupies direct binary slots
  const prioritized = [
    ...cleanRefs.filter((r) => r.role === 'person'),
    ...cleanRefs.filter((r) => r.role !== 'person'),
  ];

  const maxDirectSlots = Math.max(0, 4 - startingSlotIndex);
  const directRefs = prioritized.slice(0, maxDirectSlots);
  const overflowRefs = prioritized.slice(maxDirectSlots);

  const binarySlots = directRefs.map((ref, idx) => ({
    slotName: `input_image_${startingSlotIndex + idx}`,
    buffer: stripDataUrlPrefix(ref.dataUrl),
    role: ref.role,
    origNum: ref.origNum,
  }));

  const slotMappings = binarySlots.map(
    (s) => `${s.slotName} corresponds to user reference #${s.origNum} (${s.role})`
  );

  const overflowDescriptions: string[] = [];
  for (const ov of overflowRefs) {
    const desc = await describeReferenceWithVision(client, accountId, ov.dataUrl, ov.role);
    if (desc) {
      overflowDescriptions.push(`Reference #${ov.origNum} (${ov.role}): ${desc}`);
    }
  }

  const hasPerson = cleanRefs.some((r) => r.role === 'person');
  const identityLock = hasPerson
    ? 'CRITICAL: Strictly preserve the exact facial features, face geometry, eyes, nose, lips, skin tone, hair, expression traits, and personal identity of every person shown in the person reference images without changing or altering their face.'
    : '';

  const guidanceParts = [
    slotMappings.length ? `Reference mapping: ${slotMappings.join('; ')}.` : '',
    overflowDescriptions.length
      ? `Additional reference details to include accurately: ${overflowDescriptions.join('; ')}.`
      : '',
    identityLock,
  ].filter(Boolean);

  return {
    binarySlots,
    guidanceText: guidanceParts.join(' '),
  };
}

app.post('/api/generate', async (req, res) => {
  const {
    prompt,
    rawPrompt = '',
    styleId,
    negativePrompt,
    references = [],
    width = 1920,
    height = 1920,
    steps = 6,
    seed,
  } = req.body as {
    prompt?: string;
    rawPrompt?: string;
    styleId?: string;
    negativePrompt?: string;
    references?: InputReference[];
    width?: number;
    height?: number;
    steps?: number;
    seed?: number;
  };

  if (!prompt?.trim()) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  const targetWidth = clampResolution(width, 1920);
  const targetHeight = clampResolution(height, 1920);
  const validRefs = Array.isArray(references) ? references.slice(0, 5) : [];
  const hasReferences = validRefs.length > 0;
  const selectedModel: GenerationEngine = hasReferences
    ? '@cf/black-forest-labs/flux-2-klein-9b'
    : selectOptimalImageModel(rawPrompt || prompt, styleId);

  const session = getSessionIfExists(req);
  const hasUserCf = Boolean(session?.cloudflare?.accessToken);
  const pool = getAccountPool();
  if (!hasUserCf && pool.length === 0) {
    return res.json({
      imageDataUrl: createLuxuryDemoSvgDataUrl(
        rawPrompt || prompt,
        `LITTLE PEAR • ${targetWidth}×${targetHeight}`,
        seed || 42,
        false
      ),
      usedPrompt: prompt,
      width: targetWidth,
      height: targetHeight,
      isDemo: true,
    });
  }

  try {
    const result = await executeWithSessionOrPool(req, async (client, accountId) => {
      const translatedPrompt = await translatePromptIfArabic(
        client,
        accountId,
        prompt.trim(),
        [
          'You are a literal, faithful visual prompt translator for photorealistic image generation.',
          'Rules:',
          '1. In Arabic, translate "بنت" or "فتاة" (unless explicitly "طفلة" or "صغيرة") as "an adult young woman in her early 20s" — NEVER a child.',
          '2. Translate "ملابس بحر قطعتين" accurately as "a stylish two-piece beach swimsuit (two-piece beachwear)" and "ملابس بحر" as "beach swimwear" — NEVER a shirt, skirt, or dress.',
          '3. Preserve any reference numbers like #1, #2, #3, #4, #5 exactly so the image engine knows which reference image to use.',
          '4. Preserve EVERY spatial relationship, clothing, accessory, location, and lighting detail literally.',
          '5. When realism is requested, use: raw candid 35mm DSLR photograph, natural skin texture, authentic lighting, sharp focus, not CGI or illustration.',
          'Output ONLY the final English prompt under 125 words.',
        ].join(' ')
      );

      let finalPrompt = translatedPrompt;
      let body: Record<string, unknown> | FormData;

      if (hasReferences) {
        const refBundle = await buildMultiReferenceBundle(client, accountId, validRefs, 0);
        finalPrompt = `${translatedPrompt}. ${refBundle.guidanceText}`.trim();

        const form = new FormData();
        form.append('prompt', finalPrompt);
        form.append('width', String(targetWidth));
        form.append('height', String(targetHeight));
        for (const slot of refBundle.binarySlots) {
          form.append(
            slot.slotName,
            new Blob([new Uint8Array(slot.buffer)], { type: 'image/jpeg' }),
            `${slot.slotName}.jpg`
          );
        }
        body = form;
      } else {
        body = buildGenerationPayload(selectedModel, finalPrompt, {
          width: targetWidth,
          height: targetHeight,
          steps: Number(steps) || 6,
          seed: seed !== undefined ? Number(seed) : undefined,
          negativePrompt,
        });
      }

      let rawResponse: Response;
      try {
        rawResponse = await runWorkersAIRaw(client, accountId, selectedModel, body);
      } catch (firstErr: unknown) {
        if (isQuotaError(firstErr)) {
          throw firstErr;
        }
        const fallbackModel: GenerationEngine =
          selectedModel === '@cf/black-forest-labs/flux-2-klein-9b'
            ? '@cf/black-forest-labs/flux-2-klein-4b'
            : '@cf/black-forest-labs/flux-2-klein-9b';
        let fallbackBody: Record<string, unknown> | FormData;
        if (body instanceof FormData) {
          const refBundle = await buildMultiReferenceBundle(client, accountId, validRefs, 0);
          const f2 = new FormData();
          f2.append('prompt', finalPrompt);
          f2.append('width', String(targetWidth));
          f2.append('height', String(targetHeight));
          for (const slot of refBundle.binarySlots) {
            f2.append(
              slot.slotName,
              new Blob([new Uint8Array(slot.buffer)], { type: 'image/jpeg' }),
              `${slot.slotName}.jpg`
            );
          }
          fallbackBody = f2;
        } else {
          fallbackBody = buildGenerationPayload(fallbackModel, finalPrompt, {
            width: targetWidth,
            height: targetHeight,
            steps: Number(steps) || 6,
            seed: seed !== undefined ? Number(seed) : undefined,
            negativePrompt,
          });
        }
        rawResponse = await runWorkersAIRaw(client, accountId, fallbackModel, fallbackBody);
      }

      const imageDataUrl = await extractImageDataUrlFromResponse(rawResponse);
      return { imageDataUrl, finalPrompt };
    });

    return res.json({
      imageDataUrl: result.imageDataUrl,
      usedPrompt: result.finalPrompt,
      width: targetWidth,
      height: targetHeight,
      isDemo: false,
    });
  } catch (err: unknown) {
    const friendly = formatUserFriendlyError(err);
    return res.status(friendly.status).json({ error: friendly.message });
  }
});

async function identifyMarkedRegions(
  client: Cloudflare,
  accountId: string,
  highlightDataUrl?: string
): Promise<string> {
  if (!highlightDataUrl) return '';
  const question =
    'Look at the bright solid pink/red or gold painted brush marks on this image. Name ONLY the specific items, accessories, or small objects directly covered by those painted marks (for example: "the straw sun hat on her head and the small woven bag hanging at her hip"), and briefly state what should naturally appear behind them (such as her natural hair and the ocean/beach). Do NOT tell to remove the person unless the entire person is painted. Keep it in one short concise English phrase under 30 words.';

  try {
    const rawResponse = await runWorkersAIRaw(
      client,
      accountId,
      '@cf/google/gemma-4-26b-a4b-it',
      {
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: question },
              { type: 'image_url', image_url: { url: highlightDataUrl } },
            ],
          },
        ],
        max_tokens: 90,
        temperature: 0.2,
      }
    );
    const json = (await rawResponse.json()) as {
      result?: { response?: string; choices?: Array<{ message?: { content?: string } }> };
    };
    const text =
      json.result?.response?.trim() ||
      json.result?.choices?.[0]?.message?.content?.trim() ||
      '';
    if (text) return text;
  } catch {
    // Fallback to Moondream 3.1
  }

  try {
    const rawB64 = highlightDataUrl.includes(',')
      ? highlightDataUrl.split(',')[1]
      : highlightDataUrl;
    const rawResponse = await runWorkersAIRaw(
      client,
      accountId,
      '@cf/moondream/moondream3.1-9B-A2B',
      {
        task: 'query',
        image: rawB64,
        question,
        max_tokens: 80,
      }
    );
    const json = (await rawResponse.json()) as { result?: { answer?: string; response?: string } };
    return json.result?.answer?.trim() || json.result?.response?.trim() || '';
  } catch {
    return '';
  }
}

app.post('/api/edit', async (req, res) => {
  const {
    prompt = '',
    rawPrompt = '',
    editAction = 'restyle',
    imageDataUrl,
    maskDataUrl,
    highlightDataUrl,
    references = [],
    width = 512,
    height = 512,
    seed,
  } = req.body as {
    prompt?: string;
    rawPrompt?: string;
    editAction?: 'restyle' | 'brush' | 'erase';
    imageDataUrl?: string;
    maskDataUrl?: string;
    highlightDataUrl?: string;
    references?: InputReference[];
    width?: number;
    height?: number;
    seed?: number;
  };

  const hasMask = Boolean(maskDataUrl);
  const removalKeywords = ['احذف', 'امسح', 'أزل', 'ازل', 'إزالة', 'حذف', 'remove', 'erase', 'delete'];
  const isRemovalIntent =
    editAction === 'erase' ||
    (hasMask && removalKeywords.some((kw) => prompt.toLowerCase().includes(kw)));

  if (!imageDataUrl) {
    return res.status(400).json({ error: 'Source image is required' });
  }
  if (!isRemovalIntent && !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt is required' });
  }
  if (isRemovalIntent && !hasMask) {
    return res.status(400).json({ error: 'Brush mask is required to remove an object' });
  }

  const targetWidth = clampResolution(width, 1920);
  const targetHeight = clampResolution(height, 1920);

  const session = getSessionIfExists(req);
  const hasUserCf = Boolean(session?.cloudflare?.accessToken);
  const pool = getAccountPool();
  if (!hasUserCf && pool.length === 0) {
    return res.json({
      imageDataUrl: createLuxuryDemoSvgDataUrl(
        rawPrompt || prompt || 'Object Removal',
        `LITTLE PEAR • ${targetWidth}×${targetHeight}`,
        seed || 77,
        true
      ),
      usedPrompt: prompt,
      width: targetWidth,
      height: targetHeight,
      isDemo: true,
    });
  }

  try {
    const imgBuffer = stripDataUrlPrefix(imageDataUrl);
    const validRefs = Array.isArray(references) ? references.slice(0, 5) : [];
    const result = await executeWithSessionOrPool(req, async (client, accountId) => {
      const startingSlot = hasMask ? 2 : 1;
      const [translatedPrompt, markedTargets, refBundle] = await Promise.all([
        prompt.trim()
          ? translatePromptIfArabic(
              client,
              accountId,
              prompt.trim(),
              'Translate this image editing instruction into concise, clear English preserving any #1, #2 reference numbers (under 65 words). Output ONLY the English instruction.'
            )
          : Promise.resolve(''),
        hasMask ? identifyMarkedRegions(client, accountId, highlightDataUrl) : Promise.resolve(''),
        validRefs.length > 0
          ? buildMultiReferenceBundle(client, accountId, validRefs, startingSlot)
          : Promise.resolve({ binarySlots: [], guidanceText: '' }),
      ]);

      const targetPhrase = markedTargets
        ? `ONLY these marked elements: ${markedTargets}`
        : 'ONLY the specific small accessories or details covered by the bright painted marks in input_image_1';

      const baseEditPrompt = isRemovalIntent
        ? `Edit input_image_0 with surgical precision: cleanly REMOVE and ERASE ${targetPhrase}. Strictly KEEP the person herself, her face, body, swimsuit, skin, pose, pirate ship, birds, ocean, and beach 100% identical to input_image_0 — only reconstruct natural hair/skin/background behind the removed items. Do NOT remove the person.${translatedPrompt ? ` User note: ${translatedPrompt}` : ''}`
        : hasMask
          ? `Edit input_image_0 ONLY inside the areas covered by the bright painted marks in input_image_1 (${markedTargets || 'marked regions'}), keeping all unmarked areas and facial identity 100% identical: ${translatedPrompt}`
          : `Transform and edit input_image_0 while strictly preserving the person's exact facial features and identity: ${translatedPrompt}`;

      const finalPrompt = refBundle.guidanceText
        ? `${baseEditPrompt} ${refBundle.guidanceText}`
        : baseEditPrompt;

      const referenceMaskOrHighlight = highlightDataUrl || maskDataUrl;

      const buildEditForm = (includeSteps: boolean) => {
        const form = new FormData();
        form.append('prompt', finalPrompt);
        form.append('width', String(targetWidth));
        form.append('height', String(targetHeight));
        if (includeSteps) form.append('steps', '22');
        form.append(
          'input_image_0',
          new Blob([new Uint8Array(imgBuffer)], { type: 'image/png' }),
          'source.png'
        );
        if (hasMask && referenceMaskOrHighlight) {
          const refBuffer = stripDataUrlPrefix(referenceMaskOrHighlight);
          form.append(
            'input_image_1',
            new Blob([new Uint8Array(refBuffer)], { type: 'image/png' }),
            'marked_guide.png'
          );
        }
        for (const slot of refBundle.binarySlots) {
          form.append(
            slot.slotName,
            new Blob([new Uint8Array(slot.buffer)], { type: 'image/jpeg' }),
            `${slot.slotName}.jpg`
          );
        }
        return form;
      };

      let rawResponse: Response;
      try {
        rawResponse = await runWorkersAIRaw(
          client,
          accountId,
          '@cf/black-forest-labs/flux-2-klein-9b',
          buildEditForm(false)
        );
      } catch (firstErr: unknown) {
        if (isQuotaError(firstErr)) {
          throw firstErr;
        }
        rawResponse = await runWorkersAIRaw(
          client,
          accountId,
          '@cf/black-forest-labs/flux-2-klein-4b',
          buildEditForm(false)
        );
      }

      const editedImageDataUrl = await extractImageDataUrlFromResponse(rawResponse);
      return { editedImageDataUrl, finalPrompt };
    });

    return res.json({
      imageDataUrl: result.editedImageDataUrl,
      usedPrompt: result.finalPrompt,
      width: targetWidth,
      height: targetHeight,
      isDemo: false,
    });
  } catch (err: unknown) {
    const friendly = formatUserFriendlyError(err);
    return res.status(friendly.status).json({ error: friendly.message });
  }
});

// Serve built frontend in local production (Vercel serves dist/ via CDN)
if (!process.env.VERCEL) {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`LITTLE PEAR API server running on http://localhost:${PORT}`);
  });
}

export default app;
