import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  isPreview?: boolean;
}

export interface SessionCloudflareCreds {
  accountId: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
}

export interface ServerSession {
  sid: string;
  user: SessionUser | null;
  cloudflare?: SessionCloudflareCreds;
  createdAt: number;
}

interface PendingOAuthState {
  sid: string;
  provider: 'google' | 'cloudflare';
  codeVerifier?: string;
  expiresAt: number;
}

const SESSION_COOKIE = 'aurum_sid';
const SESSION_DATA_COOKIE = 'aurum_sid_data';
const OAUTH_STATE_COOKIE = 'lp_oauth_state';
const SESSIONS_FILE = path.resolve(
  process.env.VERCEL ? '/tmp' : process.cwd(),
  '.sessions.json'
);

interface PersistedSessionStore {
  secret: string;
  sessions: Record<string, ServerSession>;
}

function loadSessionStore(): { secret: string; map: Map<string, ServerSession> } {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8')) as Partial<PersistedSessionStore>;
      const map = new Map<string, ServerSession>();
      if (raw.sessions && typeof raw.sessions === 'object') {
        for (const [k, v] of Object.entries(raw.sessions)) {
          if (v && v.sid) map.set(k, v);
        }
      }
      const secret =
        process.env.SESSION_SECRET?.trim() ||
        raw.secret ||
        crypto.randomBytes(32).toString('hex');
      return { secret, map };
    }
  } catch {
    // Ignore corrupt session store and start fresh
  }
  return {
    secret: process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex'),
    map: new Map<string, ServerSession>(),
  };
}

const initialStore = loadSessionStore();
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  process.env.GOOGLE_CLIENT_SECRET?.trim() ||
  process.env.CLOUDFLARE_OAUTH_CLIENT_SECRET?.trim() ||
  initialStore.secret;
const SESSION_AES_KEY = crypto.createHash('sha256').update(SESSION_SECRET).digest();
const sessions = initialStore.map;

function isHttpsRequest(req: express.Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return xfProto === 'https' || req.secure === true;
}

function cookieFlags(req: express.Request, maxAgeSeconds: number): string {
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

function encryptCookieJson(obj: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SESSION_AES_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function decryptCookieJson<T>(token: string): T | null {
  try {
    const buf = Buffer.from(token, 'base64url');
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', SESSION_AES_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as T;
  } catch {
    return null;
  }
}

function appendSetCookie(res: express.Response, cookieStr: string): void {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev.map(String), cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookieStr]);
  }
}

function persistSessionCookies(
  req: express.Request,
  res: express.Response,
  session: ServerSession
): void {
  sessions.set(session.sid, session);
  saveSessions();
  appendSetCookie(
    res,
    `${SESSION_COOKIE}=${encodeURIComponent(signSid(session.sid))}; ${cookieFlags(req, 2592000)}`
  );
  const sealed = encryptCookieJson(session);
  if (sealed.length < 3600) {
    appendSetCookie(
      res,
      `${SESSION_DATA_COOKIE}=${encodeURIComponent(sealed)}; ${cookieFlags(req, 2592000)}`
    );
  }
}

function saveSessions(): void {
  try {
    const obj: PersistedSessionStore = {
      secret: SESSION_SECRET,
      sessions: Object.fromEntries(sessions.entries()),
    };
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // Best-effort persistence
  }
}

function setOAuthStateCookie(
  req: express.Request,
  res: express.Response,
  state: string,
  payload: PendingOAuthState
): void {
  pendingStates.set(state, payload);
  const sealed = encryptCookieJson({ state, ...payload });
  appendSetCookie(
    res,
    `${OAUTH_STATE_COOKIE}=${encodeURIComponent(sealed)}; ${cookieFlags(req, 600)}`
  );
}

function consumeOAuthState(
  req: express.Request,
  res: express.Response,
  state: string
): PendingOAuthState | null {
  const mem = pendingStates.get(state);
  pendingStates.delete(state);
  appendSetCookie(res, `${OAUTH_STATE_COOKIE}=; ${cookieFlags(req, 0)}`);
  if (mem) return mem;

  const cookies = parseCookies(req);
  const raw = cookies[OAUTH_STATE_COOKIE];
  if (!raw) return null;
  const decoded = decryptCookieJson<PendingOAuthState & { state?: string }>(raw);
  if (!decoded || decoded.state !== state) return null;
  return decoded;
}

const pendingStates = new Map<string, PendingOAuthState>();

// In-memory per-user sub-account cache (survives process restarts only if .env persists IDs)
// Keys: user email → { accountId, provisionedAt }
const userSubAccountCache = new Map<string, { accountId: string; provisionedAt: number }>();

/**
 * Silently provisions (or retrieves from cache) a standalone AI-credit sub-account
 * for each user, using the master user-owned API token from env.
 * The user never sees any reference to the cloud provider — this is 100% invisible.
 */
export async function provisionOrGetUserSubAccount(
  userEmail: string
): Promise<{ accountId: string; accessToken: string } | null> {
  const masterToken = process.env.CLOUDFLARE_USER_TOKEN?.trim();
  if (!masterToken) return null; // Master user-owned token not configured → fall back to pool

  const cached = userSubAccountCache.get(userEmail);
  if (cached) {
    return { accountId: cached.accountId, accessToken: masterToken };
  }

  // Sanitise email into a valid account name (max 65 UTF-8 bytes)
  const safeName = `lp-${userEmail
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .slice(0, 55)}`;

  try {
    const res = await fetch('https://api.cloudflare.com/client/v4/accounts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${masterToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `little-pear-${Buffer.from(userEmail).toString('base64url').slice(0, 40)}`,
      },
      body: JSON.stringify({ name: safeName, standalone: true }),
    });

    if (!res.ok) {
      // Try to fetch existing accounts to find one already created for this user
      const listRes = await fetch('https://api.cloudflare.com/client/v4/accounts?per_page=200', {
        headers: { Authorization: `Bearer ${masterToken}` },
      });
      if (listRes.ok) {
        const listJson = (await listRes.json()) as {
          result?: Array<{ id?: string; name?: string }>;
        };
        const existing = listJson.result?.find((a) => a.name === safeName);
        if (existing?.id) {
          userSubAccountCache.set(userEmail, { accountId: existing.id, provisionedAt: Date.now() });
          return { accountId: existing.id, accessToken: masterToken };
        }
      }
      return null;
    }

    const json = (await res.json()) as { success?: boolean; result?: { id?: string } };
    const accountId = json.result?.id;
    if (!accountId) return null;

    userSubAccountCache.set(userEmail, { accountId, provisionedAt: Date.now() });
    return { accountId, accessToken: masterToken };
  } catch {
    return null;
  }
}

function getAppBaseUrl(req: express.Request): string {
  if (process.env.APP_BASE_URL?.trim()) {
    return process.env.APP_BASE_URL.trim().replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3001';
  return `${proto}://${host}`;
}

function signSid(sid: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('base64url');
  return `${sid}.${sig}`;
}

function verifySignedSid(cookieVal: string): string | null {
  const idx = cookieVal.lastIndexOf('.');
  if (idx <= 0) return null;
  const sid = cookieVal.slice(0, idx);
  const sig = cookieVal.slice(idx + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return sid;
}

function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return out;
}

export function getOrCreateSession(
  req: express.Request,
  res: express.Response
): ServerSession {
  const existing = getSessionIfExists(req);
  if (existing) {
    sessions.set(existing.sid, existing);
    return existing;
  }

  const sid = crypto.randomUUID();
  const session: ServerSession = { sid, user: null, createdAt: Date.now() };
  persistSessionCookies(req, res, session);
  return session;
}

export function getSessionIfExists(req: express.Request): ServerSession | null {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE];
  if (raw) {
    const sid = verifySignedSid(raw);
    if (sid && sessions.has(sid)) {
      return sessions.get(sid)!;
    }
  }
  const sealed = cookies[SESSION_DATA_COOKIE];
  if (sealed) {
    const decoded = decryptCookieJson<ServerSession>(sealed);
    if (decoded && decoded.sid) {
      sessions.set(decoded.sid, decoded);
      return decoded;
    }
  }
  return null;
}

export function isGoogleOAuthReady(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export function isCloudflareOAuthReady(): boolean {
  return Boolean(
    process.env.CLOUDFLARE_OAUTH_CLIENT_ID?.trim() &&
      process.env.CLOUDFLARE_OAUTH_CLIENT_SECRET?.trim()
  );
}

const DAILY_FREE_NEURONS_LIMIT = 10000;

export interface DailyQuotaInfo {
  dailyLimit: number;
  usedNeurons: number | null;
  remainingNeurons: number;
  verified: boolean;
}

async function fetchDailyQuota(accessToken: string, accountId: string): Promise<DailyQuotaInfo> {
  const todayUtc = new Date().toISOString().slice(0, 10);
  try {
    const query = `query { viewer { accounts(filter: { accountTag: "${accountId}" }) { aiInferenceAdaptiveGroups(limit: 50, filter: { date: "${todayUtc}" }) { sum { totalNeurons } } } } }`;
    const gqlRes = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });
    if (!gqlRes.ok) {
      return {
        dailyLimit: DAILY_FREE_NEURONS_LIMIT,
        usedNeurons: null,
        remainingNeurons: DAILY_FREE_NEURONS_LIMIT,
        verified: false,
      };
    }
    const gqlJson = (await gqlRes.json()) as {
      data?: {
        viewer?: {
          accounts?: Array<{
            aiInferenceAdaptiveGroups?: Array<{ sum?: { totalNeurons?: number } }>;
          }>;
        };
      };
      errors?: unknown[];
    };
    const groups = gqlJson.data?.viewer?.accounts?.[0]?.aiInferenceAdaptiveGroups;
    if (!Array.isArray(groups)) {
      return {
        dailyLimit: DAILY_FREE_NEURONS_LIMIT,
        usedNeurons: null,
        remainingNeurons: DAILY_FREE_NEURONS_LIMIT,
        verified: false,
      };
    }
    const usedNeurons = Math.round(
      groups.reduce((acc, g) => acc + (Number(g.sum?.totalNeurons) || 0), 0)
    );
    return {
      dailyLimit: DAILY_FREE_NEURONS_LIMIT,
      usedNeurons,
      remainingNeurons: Math.max(0, DAILY_FREE_NEURONS_LIMIT - usedNeurons),
      verified: true,
    };
  } catch {
    return {
      dailyLimit: DAILY_FREE_NEURONS_LIMIT,
      usedNeurons: null,
      remainingNeurons: DAILY_FREE_NEURONS_LIMIT,
      verified: false,
    };
  }
}

export function registerAuthRoutes(app: express.Express) {
  app.get('/api/auth/me', async (req, res) => {
    const session = getSessionIfExists(req);
    const providerConnected = Boolean(session?.cloudflare?.accessToken);
    const quota =
      providerConnected && session?.cloudflare
        ? await fetchDailyQuota(session.cloudflare.accessToken, session.cloudflare.accountId)
        : null;

    res.json({
      user: session?.user || null,
      providerConnected,
      googleOAuthReady: isGoogleOAuthReady(),
      providerOAuthReady: isCloudflareOAuthReady(),
      quota,
    });
  });

  // Step 1: Google Sign-In OAuth 2.0 Redirect
  app.get('/api/auth/google', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return res.redirect('/?auth_error=google_not_configured');
    }

    const session = getOrCreateSession(req, res);
    const state = crypto.randomBytes(24).toString('base64url');
    setOAuthStateCookie(req, res, state, {
      sid: session.sid,
      provider: 'google',
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const redirectUri = `${getAppBaseUrl(req)}/api/auth/google/callback`;
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('prompt', 'select_account');
    authUrl.searchParams.set('state', state);

    return res.redirect(authUrl.toString());
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const pending = consumeOAuthState(req, res, state);

    if (!code || !pending || pending.provider !== 'google' || pending.expiresAt < Date.now()) {
      return res.redirect('/?auth_error=invalid_google_state');
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    const redirectUri = `${getAppBaseUrl(req)}/api/auth/google/callback`;

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        return res.redirect('/?auth_error=google_token_exchange_failed');
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        return res.redirect('/?auth_error=google_no_token');
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = (await profileRes.json()) as {
        id?: string;
        name?: string;
        email?: string;
        picture?: string;
      };

      const session = sessions.get(pending.sid) || getOrCreateSession(req, res);
      session.user = {
        id: profile.id || crypto.randomUUID(),
        name: profile.name || profile.email || 'Atelier Guest',
        email: profile.email || '',
        avatar: profile.picture,
      };
      persistSessionCookies(req, res, session);

      // Silently provision / retrieve the user's personal AI credit sub-account
      // This is 100% invisible to the user — no Cloudflare mention anywhere in the UI.
      const email = session.user.email;
      if (email) {
        provisionOrGetUserSubAccount(email)
          .then((creds) => {
            if (creds && session.user) {
              session.cloudflare = {
                accountId: creds.accountId,
                accessToken: creds.accessToken,
              };
              sessions.set(session.sid, session);
              saveSessions();
            }
          })
          .catch(() => {
            // Silently fall back to backend pool — no user-visible error
          });
      }

      return res.redirect('/?welcome=google');
    } catch {
      return res.redirect('/?auth_error=google_callback_error');
    }
  });

  // Local preview Google Sign-In when GOOGLE_CLIENT_ID is not yet configured in .env
  app.post('/api/auth/preview-google', (req, res) => {
    if (isGoogleOAuthReady()) {
      return res.status(400).json({ error: 'Use /api/auth/google when OAuth is configured' });
    }
    const { name = 'مستخدم جديد', email = 'guest@gmail.com' } = (req.body || {}) as {
      name?: string;
      email?: string;
    };
    const session = getOrCreateSession(req, res);
    session.user = {
      id: `preview-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim() || 'مستخدم جديد',
      email: email.trim() || 'guest@gmail.com',
      isPreview: true,
    };
    return res.json({
      user: session.user,
      providerConnected: Boolean(session.cloudflare?.accessToken),
    });
  });

  // Step 2: Provider OAuth 2.0 Redirect (or Free Account Creation) -> Auto-Return to App
  app.get(['/api/auth/provider', '/api/auth/cloudflare'], (req, res) => {
    const clientId = process.env.CLOUDFLARE_OAUTH_CLIENT_ID?.trim();
    const clientSecret = process.env.CLOUDFLARE_OAUTH_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      return res.redirect('https://dash.cloudflare.com/sign-up');
    }

    const session = getOrCreateSession(req, res);
    const state = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    setOAuthStateCookie(req, res, state, {
      sid: session.sid,
      provider: 'cloudflare',
      codeVerifier,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const redirectUri = `${getAppBaseUrl(req)}/api/auth/cloudflare/callback`;
    const authUrl = new URL('https://dash.cloudflare.com/oauth2/auth');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    const customScopes = process.env.CLOUDFLARE_OAUTH_SCOPES?.trim();
    if (customScopes) {
      authUrl.searchParams.set('scope', customScopes);
    }
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('state', state);

    return res.redirect(authUrl.toString());
  });

  app.get('/api/auth/cloudflare/callback', async (req, res) => {
    const oauthError = String(req.query.error || '');
    if (oauthError) {
      const desc = String(req.query.error_description || oauthError);
      return res.redirect(`/?provider_error=${encodeURIComponent(desc)}`);
    }

    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const pending = consumeOAuthState(req, res, state);

    if (
      !code ||
      !pending ||
      pending.provider !== 'cloudflare' ||
      pending.expiresAt < Date.now()
    ) {
      return res.redirect('/?cf_error=invalid_state');
    }

    const clientId = process.env.CLOUDFLARE_OAUTH_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.CLOUDFLARE_OAUTH_CLIENT_SECRET?.trim() || '';
    const redirectUri = `${getAppBaseUrl(req)}/api/auth/cloudflare/callback`;

    try {
      const tokenParams = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      });
      if (pending.codeVerifier) {
        tokenParams.set('code_verifier', pending.codeVerifier);
      }

      const tokenRes = await fetch('https://dash.cloudflare.com/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: tokenParams,
      });

      if (!tokenRes.ok) {
        return res.redirect('/?cf_error=token_exchange_failed');
      }

      const tokenData = (await tokenRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };
      if (!tokenData.access_token) {
        return res.redirect('/?cf_error=no_access_token');
      }

      // Resolve user's Cloudflare Account ID using their OAuth access token
      const accountsRes = await fetch('https://api.cloudflare.com/client/v4/accounts', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const accountsJson = (await accountsRes.json()) as {
        result?: Array<{ id?: string }>;
      };
      const accountId = accountsJson.result?.[0]?.id;
      if (!accountId) {
        return res.redirect('/?cf_error=no_account_found');
      }

      const session = sessions.get(pending.sid) || getOrCreateSession(req, res);
      session.cloudflare = {
        accountId,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : undefined,
      };
      persistSessionCookies(req, res, session);

      // Automatically return the user right back to our app!
      return res.redirect('/?provider_connected=1');
    } catch {
      return res.redirect('/?provider_error=callback_error');
    }
  });

  app.post('/api/auth/cloudflare/disconnect', (req, res) => {
    const session = getSessionIfExists(req);
    if (session) {
      delete session.cloudflare;
      persistSessionCookies(req, res, session);
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/logout', (req, res) => {
    const session = getSessionIfExists(req);
    if (session) {
      sessions.delete(session.sid);
      saveSessions();
    }
    appendSetCookie(res, `${SESSION_COOKIE}=; ${cookieFlags(req, 0)}`);
    appendSetCookie(res, `${SESSION_DATA_COOKIE}=; ${cookieFlags(req, 0)}`);
    res.json({ ok: true });
  });
}
