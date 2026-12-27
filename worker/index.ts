import { handleBlogRequest } from './blog';
import {
  checkDbHealth,
  isUuid,
  withPublicShareRead,
  withUserTransaction,
  type DbEnv,
} from './db';

export interface RekfyEnv extends DbEnv {
  readonly ASSETS: Fetcher;
  readonly ACCOUNT_SERVICE?: Fetcher;
  readonly PAINEL_SERVICE?: Fetcher;
  readonly PRODUCT_ID?: string;
  readonly ENV_NAME?: string;
  readonly ACCOUNT_URL?: string;
  readonly HUB_URL?: string;
  readonly ADSENSE_CLIENT_ID?: string;
}

interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly emailVerified: boolean;
}

const SESSION_COOKIE = '__Host-satortenet_session';
const OIDC_COOKIE = '__Host-satortenet_rekfy_oidc';
const DEFAULT_ACCOUNT_URL = 'https://account.satortenet.com';
const DEFAULT_SESSION_TTL = 60 * 60 * 24 * 7;
const MAX_JSON_BYTES = 64_000;

const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), geolocation=()',
  'X-Frame-Options': 'DENY',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' https://accounts.google.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: https://*.googleusercontent.com; media-src 'self' blob:; connect-src 'self' https://www.googleapis.com https://accounts.google.com https://*.googleusercontent.com https://cloudflareinsights.com; frame-src https://drive.google.com https://accounts.google.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

const PRIVATE_NOINDEX_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

function json(
  body: unknown,
  status = 200,
  extraHeaders: Readonly<Record<string, string>> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...PRIVATE_NOINDEX_HEADERS,
      ...extraHeaders,
    },
  });
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  const prefix = `${name}=`;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length);
    }
  }
  return null;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function generateOpaqueToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toBase64Url(new Uint8Array(digest));
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.byteLength !== bb.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < ba.byteLength; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function assertSameOrigin(request: Request, requestUrl: URL): Response | null {
  const origin = request.headers.get('Origin');
  if (origin !== null) {
    return origin === requestUrl.origin ? null : json({ error: 'invalid_origin' }, 403);
  }
  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (secFetchSite === 'same-origin') {
    return null;
  }
  return json({ error: 'invalid_origin' }, 403);
}

type RateLimitResult = 'ok' | 'limited' | 'error';

async function checkPublicRateLimit(
  request: Request,
  env: RekfyEnv,
  scope = 'rekfy-pub',
  subject?: string,
): Promise<RateLimitResult> {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  const xffIp = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  const ip = cfIp || xffIp || (subject ? '' : 'unknown');
  const key = subject ? `${scope}:${subject}:${ip || 'no-ip'}` : `${scope}:${ip}`;
  const ipHash = await sha256Base64Url(key);
  try {
    return await withPublicShareRead(env, async (client) => {
      const res = await client.query<{ ok: boolean }>(
        'SELECT check_public_share_rate_limit($1, 60, 60) AS ok',
        [ipHash],
      );
      return res.rows[0]?.ok === false ? 'limited' : 'ok';
    });
  } catch {
    return 'error';
  }
}

async function readJsonBody(
  request: Request,
): Promise<{ data: Record<string, unknown> } | { error: Response }> {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return { error: json({ error: 'unsupported_media_type' }, 415) };
  }
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_JSON_BYTES) {
    return { error: json({ error: 'payload_too_large' }, 413) };
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_JSON_BYTES) {
    return { error: json({ error: 'payload_too_large' }, 413) };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: json({ error: 'invalid_json' }, 400) };
    }
    return { data: parsed as Record<string, unknown> };
  } catch {
    return { error: json({ error: 'invalid_json' }, 400) };
  }
}

const DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{5,128}$/;

function safeDriveId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return DRIVE_ID_PATTERN.test(trimmed) ? trimmed : null;
}

function safeDriveWebViewLink(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== 'https:') return null;
    if (u.hostname !== 'drive.google.com' && u.hostname !== 'docs.google.com') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function buildDriveFallbackLink(fileId: string, storedLink: string | null): string {
  return (
    safeDriveWebViewLink(storedLink) ??
    `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`
  );
}

function nonEmptyString(value: unknown, max = 200): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function buildEmbedUrl(fileId: string, resourceKey?: string | null): string {
  const base = `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
  return resourceKey ? `${base}?resourcekey=${encodeURIComponent(resourceKey)}` : base;
}

async function verifySession(request: Request, env: RekfyEnv): Promise<AuthUser | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || token.length < 32 || !env.ACCOUNT_SERVICE) {
    return null;
  }
  try {
    const res = await env.ACCOUNT_SERVICE.fetch(
      'https://account.internal/api/v1/internal/sessions/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: env.PRODUCT_ID ?? 'rekfy',
          token,
        }),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { authenticated?: boolean; user?: AuthUser | null };
    if (!data.authenticated || !data.user?.id || !isUuid(data.user.id)) return null;
    return data.user;
  } catch {
    return null;
  }
}

async function requireUser(
  request: Request,
  env: RekfyEnv,
): Promise<{ user: AuthUser } | { error: Response }> {
  const user = await verifySession(request, env);
  if (!user) {
    return { error: json({ error: 'auth_required' }, 401) };
  }
  return { user };
}

async function handleHealth(env: RekfyEnv): Promise<Response> {
  const health = await checkDbHealth(env);
  const ok = health.db === 'connected' && health.rekfyAppRole;
  return json(
    {
      ok,
      service: 'rekfy',
      env: env.ENV_NAME ?? 'staging',
      db: health.db,
      rekfyAppRole: health.rekfyAppRole,
      ssoBound: Boolean(env.ACCOUNT_SERVICE),
    },
    ok ? 200 : 503,
  );
}

export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '/inicio';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('://') ||
    trimmed.includes('\\') ||
    /[\r\n\t]/.test(trimmed) ||
    trimmed === '/api' ||
    trimmed.startsWith('/api/')
  ) {
    return '/inicio';
  }
  return trimmed.slice(0, 200);
}

async function handleAuthLogin(requestUrl: URL, env: RekfyEnv): Promise<Response> {
  const accountUrl = (env.ACCOUNT_URL ?? DEFAULT_ACCOUNT_URL).replace(/\/+$/, '');
  const state = generateOpaqueToken(24);
  const verifier = generateOpaqueToken(32);
  const challenge = await sha256Base64Url(verifier);
  const redirectUri = `${requestUrl.origin}/api/v1/auth/sso/callback`;
  const returnTo = sanitizeReturnTo(requestUrl.searchParams.get('returnTo'));

  const authUrl = new URL(`${accountUrl}/entrar`);
  authUrl.searchParams.set('client_id', env.PRODUCT_ID ?? 'rekfy');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('state', state);

  const oidcPayload = encodeURIComponent(JSON.stringify({ state, verifier, returnTo }));
  return new Response(null, {
    status: 302,
    headers: {
      ...PRIVATE_NOINDEX_HEADERS,
      Location: authUrl.toString(),
      'Set-Cookie': `${OIDC_COOKIE}=${oidcPayload}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}

async function handleAuthCallback(
  request: Request,
  requestUrl: URL,
  env: RekfyEnv,
): Promise<Response> {
  const clearOidc = `${OIDC_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
  const code = requestUrl.searchParams.get('code') ?? '';
  const state = requestUrl.searchParams.get('state') ?? '';
  const rawCookie = readCookie(request, OIDC_COOKIE);

  if (!code || !state || !rawCookie || !env.ACCOUNT_SERVICE) {
    return new Response(null, {
      status: 302,
      headers: { Location: '/?auth=error', 'Set-Cookie': clearOidc, ...PRIVATE_NOINDEX_HEADERS },
    });
  }

  let parsed: { state?: string; verifier?: string; returnTo?: string };
  try {
    parsed = JSON.parse(decodeURIComponent(rawCookie)) as {
      state?: string;
      verifier?: string;
      returnTo?: string;
    };
  } catch {
    return new Response(null, {
      status: 302,
      headers: { Location: '/?auth=error', 'Set-Cookie': clearOidc, ...PRIVATE_NOINDEX_HEADERS },
    });
  }

  if (!parsed.state || !parsed.verifier || !constantTimeEqual(parsed.state, state)) {
    return new Response(null, {
      status: 302,
      headers: { Location: '/?auth=state_mismatch', 'Set-Cookie': clearOidc, ...PRIVATE_NOINDEX_HEADERS },
    });
  }

  let exchanged: { sessionToken?: string; expiresIn?: number };
  try {
    const exchangeRes = await env.ACCOUNT_SERVICE.fetch(
      'https://account.internal/api/v1/internal/sessions/exchange',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          codeVerifier: parsed.verifier,
          clientId: env.PRODUCT_ID ?? 'rekfy',
          redirectUri: `${requestUrl.origin}/api/v1/auth/sso/callback`,
        }),
      },
    );

    if (!exchangeRes.ok) {
      return new Response(null, {
        status: 302,
        headers: { Location: '/?auth=exchange_failed', 'Set-Cookie': clearOidc, ...PRIVATE_NOINDEX_HEADERS },
      });
    }

    exchanged = (await exchangeRes.json()) as {
      sessionToken?: string;
      expiresIn?: number;
    };
  } catch {
    return new Response(null, {
      status: 302,
      headers: { Location: '/?auth=exchange_failed', 'Set-Cookie': clearOidc, ...PRIVATE_NOINDEX_HEADERS },
    });
  }
  if (!exchanged.sessionToken) {
    return new Response(null, {
      status: 302,
      headers: { Location: '/?auth=invalid_session', 'Set-Cookie': clearOidc, ...PRIVATE_NOINDEX_HEADERS },
    });
  }

  const ttl = Math.max(60, Number(exchanged.expiresIn ?? DEFAULT_SESSION_TTL));
  const target = sanitizeReturnTo(parsed.returnTo);
  const headers = new Headers(PRIVATE_NOINDEX_HEADERS);
  headers.set('Location', target);
  headers.append('Set-Cookie', clearOidc);
  headers.append(
    'Set-Cookie',
    `${SESSION_COOKIE}=${exchanged.sessionToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ttl}`,
  );
  return new Response(null, { status: 302, headers });
}

async function handleAuthLogout(
  request: Request,
  requestUrl: URL,
  env: RekfyEnv,
): Promise<Response> {
  const csrfErr = assertSameOrigin(request, requestUrl);
  if (csrfErr) return csrfErr;

  const token = readCookie(request, SESSION_COOKIE);
  if (token && env.ACCOUNT_SERVICE) {
    await env.ACCOUNT_SERVICE.fetch('https://account.internal/api/v1/internal/sessions/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: env.PRODUCT_ID ?? 'rekfy', token }),
    }).catch(() => {});
  }

  return json(
    { ok: true },
    200,
    { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` },
  );
}

async function handlePublicVideo(request: Request, token: string, env: RekfyEnv): Promise<Response> {
  const rl = await checkPublicRateLimit(request, env, 'rekfy-pub');
  if (rl === 'limited') {
    return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
  }
  if (rl === 'error') {
    return json({ error: 'service_unavailable' }, 503);
  }
  if (!token || token.length < 16) return json({ error: 'not_found' }, 404);
  const digest = await sha256Base64Url(token);
  try {
    const row = await withPublicShareRead(env, async (client) => {
      const res = await client.query<{
        share_id: string;
        video_id: string;
        title: string;
        mime_type: string;
        duration_ms: number;
        provider_file_id: string;
        resource_key: string | null;
        web_view_link: string | null;
        access_mode: string;
        publication_state: string;
      }>('SELECT * FROM resolve_public_video_share($1)', [digest]);
      return res.rows[0] ?? null;
    });
    if (!row) return json({ error: 'not_found' }, 404);
    return json({
      video: {
        id: row.video_id,
        title: row.title,
        mimeType: row.mime_type,
        durationMs: row.duration_ms,
        accessMode: row.access_mode,
        publicationState: row.publication_state,
        embedUrl: buildEmbedUrl(row.provider_file_id, row.resource_key),
        webViewLink: buildDriveFallbackLink(row.provider_file_id, row.web_view_link),
      },
    });
  } catch {
    return json({ error: 'service_unavailable' }, 503);
  }
}

async function handlePublicTrail(request: Request, token: string, env: RekfyEnv): Promise<Response> {
  const rl = await checkPublicRateLimit(request, env, 'rekfy-pub');
  if (rl === 'limited') {
    return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
  }
  if (rl === 'error') {
    return json({ error: 'service_unavailable' }, 503);
  }
  if (!token || token.length < 16) return json({ error: 'not_found' }, 404);
  const digest = await sha256Base64Url(token);
  try {
    const rows = await withPublicShareRead(env, async (client) => {
      const res = await client.query<{
        share_id: string;
        trail_id: string;
        trail_title: string;
        access_mode: string;
        video_id: string;
        video_title: string;
        mime_type: string;
        duration_ms: number;
        provider_file_id: string;
        resource_key: string | null;
        web_view_link: string | null;
        video_position: number;
      }>('SELECT * FROM resolve_public_trail_share($1)', [digest]);
      return res.rows;
    });
    const first = rows[0];
    if (!first) return json({ error: 'not_found' }, 404);
    return json({
      trail: {
        id: first.trail_id,
        title: first.trail_title,
        accessMode: first.access_mode,
        videos: rows.map((r) => ({
          id: r.video_id,
          title: r.video_title,
          mimeType: r.mime_type,
          durationMs: r.duration_ms,
          position: r.video_position,
          embedUrl: buildEmbedUrl(r.provider_file_id, r.resource_key),
          webViewLink: buildDriveFallbackLink(r.provider_file_id, r.web_view_link),
        })),
      },
    });
  } catch {
    return json({ error: 'service_unavailable' }, 503);
  }
}

async function handleApi(request: Request, url: URL, env: RekfyEnv): Promise<Response> {
  const { pathname } = url;
  const { method } = request;

  // Health & Auth
  if (pathname === '/api/v1/health' && method === 'GET') return handleHealth(env);
  if (pathname === '/api/v1/auth/login' && method === 'GET') return handleAuthLogin(url, env);
  if (pathname === '/api/v1/auth/sso/callback' && method === 'GET') {
    return handleAuthCallback(request, url, env);
  }
  if (pathname === '/api/v1/auth/me' && method === 'GET') {
    const user = await verifySession(request, env);
    return json({
      authenticated: Boolean(user),
      user,
      ssoBound: Boolean(env.ACCOUNT_SERVICE),
    });
  }
  if (pathname === '/api/v1/auth/logout' && method === 'POST') {
    return handleAuthLogout(request, url, env);
  }

  // Public share resolution (no login required)
  const pubVideoMatch = /^\/api\/v1\/public\/videos\/([^/]+)$/.exec(pathname);
  if (pubVideoMatch && method === 'GET') {
    return handlePublicVideo(request, decodeURIComponent(pubVideoMatch[1] ?? ''), env);
  }
  const pubTrailMatch = /^\/api\/v1\/public\/trails\/([^/]+)$/.exec(pathname);
  if (pubTrailMatch && method === 'GET') {
    return handlePublicTrail(request, decodeURIComponent(pubTrailMatch[1] ?? ''), env);
  }

  // All remaining routes require authenticated Satortenet session.
  const auth = await requireUser(request, env);
  if ('error' in auth) return auth.error;
  const { user } = auth;

  if (method !== 'GET' && method !== 'HEAD') {
    const csrfErr = assertSameOrigin(request, url);
    if (csrfErr) return csrfErr;
  }

  // Drive connections
  if (pathname === '/api/v1/drive-connections' && method === 'GET') {
    const rows = await withUserTransaction(env, user.id, async (client) => {
      const res = await client.query(
        `SELECT id, google_account_ref, root_folder_id, unassigned_folder_id, status, created_at, updated_at
           FROM drive_connections ORDER BY created_at DESC`,
      );
      return res.rows;
    });
    return json({ connections: rows });
  }
  if (pathname === '/api/v1/drive-connections' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if ('error' in parsed) return parsed.error;
    const googleAccountRef = nonEmptyString(parsed.data.googleAccountRef, 255);
    const rootFolderId = safeDriveId(parsed.data.rootFolderId);
    const rawUnassigned = parsed.data.unassignedFolderId;
    const unassignedFolderId =
      rawUnassigned === null || rawUnassigned === undefined ? null : safeDriveId(rawUnassigned);
    if (
      !googleAccountRef ||
      !rootFolderId ||
      (rawUnassigned !== null && rawUnassigned !== undefined && !unassignedFolderId)
    ) {
      return json({ error: 'invalid_payload' }, 400);
    }
    const row = await withUserTransaction(env, user.id, async (client) => {
      const res = await client.query(
        `INSERT INTO drive_connections (owner_user_id, google_account_ref, root_folder_id, unassigned_folder_id, status)
         VALUES ($1, $2, $3, $4, 'active')
         ON CONFLICT (owner_user_id, google_account_ref)
         DO UPDATE SET root_folder_id = EXCLUDED.root_folder_id,
                       unassigned_folder_id = COALESCE(EXCLUDED.unassigned_folder_id, drive_connections.unassigned_folder_id),
                       status = 'active'
         RETURNING id, google_account_ref, root_folder_id, unassigned_folder_id, status, created_at, updated_at`,
        [user.id, googleAccountRef, rootFolderId, unassignedFolderId],
      );
      return res.rows[0];
    });
    return json({ connection: row }, 201);
  }

  // Trails CRUD
  if (pathname === '/api/v1/trails' && method === 'GET') {
    const rows = await withUserTransaction(env, user.id, async (client) => {
      const res = await client.query(
        `SELECT t.id, t.connection_id, t.folder_id, t.title, t.status, t.created_at, t.updated_at,
                (SELECT count(*)::int FROM videos v WHERE v.trail_id = t.id) AS video_count,
                EXISTS (
                  SELECT 1 FROM trail_shares ts WHERE ts.trail_id = t.id AND ts.status = 'active'
                ) AS has_active_share,
                (
                  SELECT ts.access_mode FROM trail_shares ts
                   WHERE ts.trail_id = t.id AND ts.status = 'active'
                   ORDER BY ts.created_at DESC LIMIT 1
                ) AS share_access_mode
           FROM trails t
          ORDER BY t.created_at DESC`,
      );
      return res.rows;
    });
    return json({ trails: rows });
  }
  if (pathname === '/api/v1/trails' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if ('error' in parsed) return parsed.error;
    const connectionId = nonEmptyString(parsed.data.connectionId, 64);
    const folderId = safeDriveId(parsed.data.folderId);
    const title = nonEmptyString(parsed.data.title, 200);
    if (!connectionId || !isUuid(connectionId) || !folderId || !title) {
      return json({ error: 'invalid_payload' }, 400);
    }
    const row = await withUserTransaction(env, user.id, async (client) => {
      const connCheck = await client.query('SELECT id FROM drive_connections WHERE id = $1', [
        connectionId,
      ]);
      if (!connCheck.rows[0]) return null;
      const res = await client.query(
        `INSERT INTO trails (owner_user_id, connection_id, folder_id, title)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (connection_id, folder_id)
         DO UPDATE SET title = EXCLUDED.title, status = 'active'
         RETURNING id, connection_id, folder_id, title, status, created_at, updated_at`,
        [user.id, connectionId, folderId, title],
      );
      return res.rows[0] ?? null;
    });
    return row ? json({ trail: row }, 201) : json({ error: 'connection_not_found' }, 404);
  }

  const trailMatch = /^\/api\/v1\/trails\/([^/]+)$/.exec(pathname);
  if (trailMatch) {
    const trailId = trailMatch[1] ?? '';
    if (!isUuid(trailId)) return json({ error: 'invalid_id' }, 400);
    if (method === 'PATCH') {
      const parsed = await readJsonBody(request);
      if ('error' in parsed) return parsed.error;
      const title = nonEmptyString(parsed.data.title, 200);
      const status =
        parsed.data.status === 'active' || parsed.data.status === 'archived'
          ? parsed.data.status
          : null;
      if (!title && !status) return json({ error: 'invalid_payload' }, 400);
      const row = await withUserTransaction(env, user.id, async (client) => {
        const res = await client.query(
          `UPDATE trails
              SET title = COALESCE($2, title),
                  status = COALESCE($3, status)
            WHERE id = $1
            RETURNING id, connection_id, folder_id, title, status, created_at, updated_at`,
          [trailId, title, status],
        );
        if (res.rows[0] && status === 'archived') {
          await client.query(
            "UPDATE trail_shares SET status = 'revoked', revoked_at = now() WHERE trail_id = $1 AND status = 'active'",
            [trailId],
          );
        }
        return res.rows[0] ?? null;
      });
      return row ? json({ trail: row }) : json({ error: 'not_found' }, 404);
    }
    if (method === 'DELETE') {
      const deleted = await withUserTransaction(env, user.id, async (client) => {
        const res = await client.query('DELETE FROM trails WHERE id = $1 RETURNING id', [trailId]);
        return (res.rowCount ?? 0) > 0;
      });
      return deleted ? json({ ok: true }) : json({ error: 'not_found' }, 404);
    }
  }

  // Trail Reorder
  const trailReorderMatch = /^\/api\/v1\/trails\/([^/]+)\/reorder$/.exec(pathname);
  if (trailReorderMatch && method === 'POST') {
    const trailId = trailReorderMatch[1] ?? '';
    if (!isUuid(trailId)) return json({ error: 'invalid_id' }, 400);
    const parsed = await readJsonBody(request);
    if ('error' in parsed) return parsed.error;
    const videoIds = Array.isArray(parsed.data.videoIds)
      ? parsed.data.videoIds.filter((v): v is string => typeof v === 'string' && isUuid(v))
      : [];
    if (videoIds.length === 0) return json({ error: 'invalid_payload' }, 400);
    const ok = await withUserTransaction(env, user.id, async (client) => {
      const check = await client.query('SELECT id FROM trails WHERE id = $1', [trailId]);
      if (!check.rows[0]) return false;
      for (let i = 0; i < videoIds.length; i++) {
        await client.query(
          'UPDATE videos SET position = $3 WHERE id = $1 AND trail_id = $2',
          [videoIds[i], trailId, i],
        );
      }
      return true;
    });
    return ok ? json({ ok: true }) : json({ error: 'not_found' }, 404);
  }

  // Trail Share
  const trailShareMatch = /^\/api\/v1\/trails\/([^/]+)\/share$/.exec(pathname);
  if (trailShareMatch) {
    const trailId = trailShareMatch[1] ?? '';
    if (!isUuid(trailId)) return json({ error: 'invalid_id' }, 400);
    if (method === 'GET') {
      const result = await withUserTransaction(env, user.id, async (client) => {
        const check = await client.query('SELECT id FROM trails WHERE id = $1', [trailId]);
        if (!check.rows[0]) return { status: 404 as const };
        const shareRes = await client.query<{
          id: string;
          access_mode: 'anyone' | 'restricted';
          created_at: string;
        }>(
          `SELECT id, access_mode, created_at
             FROM trail_shares
            WHERE trail_id = $1 AND status = 'active'
            ORDER BY created_at DESC
            LIMIT 1`,
          [trailId],
        );
        const active = shareRes.rows[0];
        if (!active) return { status: 200 as const, activeShare: null };
        const vidsRes = await client.query<{ video_id: string }>(
          `SELECT video_id
             FROM trail_share_videos
            WHERE trail_share_id = $1
            ORDER BY position ASC`,
          [active.id],
        );
        return {
          status: 200 as const,
          activeShare: {
            id: active.id,
            accessMode: active.access_mode,
            createdAt: active.created_at,
            videoIds: vidsRes.rows.map((r) => r.video_id),
          },
        };
      });
      if (result.status === 404) return json({ error: 'not_found' }, 404);
      return json({ activeShare: result.activeShare });
    }
    if (method === 'POST') {
      const parsed = await readJsonBody(request);
      if ('error' in parsed) return parsed.error;
      const accessMode = parsed.data.accessMode === 'restricted' ? 'restricted' : 'anyone';
      const rotate = parsed.data.rotate === true;
      const videoIds = Array.isArray(parsed.data.videoIds)
        ? parsed.data.videoIds.filter((v): v is string => typeof v === 'string' && isUuid(v))
        : [];
      if (videoIds.length === 0) return json({ error: 'empty_selection' }, 400);
      const uniqueVideoIds = Array.from(new Set(videoIds));
      const rawToken = generateOpaqueToken(32);
      const tokenDigest = await sha256Base64Url(rawToken);
      const share = await withUserTransaction(env, user.id, async (client) => {
        const check = await client.query('SELECT id FROM trails WHERE id = $1', [trailId]);
        if (!check.rows[0]) return { status: 404 as const };
        const ownedVideos = await client.query<{ id: string }>(
          'SELECT id FROM videos WHERE trail_id = $1 AND id = ANY($2::uuid[])',
          [trailId, uniqueVideoIds],
        );
        const ownedSet = new Set(ownedVideos.rows.map((r) => r.id));
        if (ownedSet.size !== uniqueVideoIds.length) {
          return { status: 400 as const };
        }

        if (!rotate) {
          const existingRes = await client.query<{ id: string }>(
            `SELECT id FROM trail_shares
              WHERE trail_id = $1 AND status = 'active'
              ORDER BY created_at DESC LIMIT 1`,
            [trailId],
          );
          const existingId = existingRes.rows[0]?.id;
          if (existingId) {
            await client.query(
              'UPDATE trail_shares SET access_mode = $2 WHERE id = $1',
              [existingId, accessMode],
            );
            await client.query(
              'DELETE FROM trail_share_videos WHERE trail_share_id = $1',
              [existingId],
            );
            for (let i = 0; i < uniqueVideoIds.length; i++) {
              await client.query(
                `INSERT INTO trail_share_videos (trail_share_id, video_id, owner_user_id, position)
                 VALUES ($1, $2, $3, $4)`,
                [existingId, uniqueVideoIds[i], user.id, i],
              );
            }
            return {
              status: 200 as const,
              share: {
                id: existingId,
                token: null,
                shareUrl: null,
                accessMode,
                updatedExisting: true,
              },
            };
          }
        }

        await client.query(
          "UPDATE trail_shares SET status = 'revoked', revoked_at = now() WHERE trail_id = $1 AND status = 'active'",
          [trailId],
        );
        const created = await client.query<{ id: string }>(
          `INSERT INTO trail_shares (owner_user_id, trail_id, token_digest, access_mode, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [user.id, trailId, tokenDigest, accessMode],
        );
        const shareId = created.rows[0]?.id;
        if (!shareId) return { status: 500 as const };
        for (let i = 0; i < uniqueVideoIds.length; i++) {
          await client.query(
            `INSERT INTO trail_share_videos (trail_share_id, video_id, owner_user_id, position)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (trail_share_id, video_id) DO UPDATE SET position = EXCLUDED.position`,
            [shareId, uniqueVideoIds[i], user.id, i],
          );
        }
        return {
          status: 201 as const,
          share: {
            id: shareId,
            token: rawToken,
            shareUrl: `${url.origin}/t/${rawToken}`,
            accessMode,
            updatedExisting: false,
          },
        };
      });
      if (share.status === 404) return json({ error: 'not_found' }, 404);
      if (share.status === 400) return json({ error: 'invalid_video_selection' }, 400);
      if (share.status === 200) return json({ share: share.share }, 200);
      return share.status === 201 ? json({ share: share.share }, 201) : json({ error: 'share_failed' }, 500);
    }
    if (method === 'DELETE') {
      await withUserTransaction(env, user.id, async (client) => {
        await client.query(
          "UPDATE trail_shares SET status = 'revoked', revoked_at = now() WHERE trail_id = $1 AND status = 'active'",
          [trailId],
        );
      });
      return json({ ok: true });
    }
  }

  // Videos CRUD
  if (pathname === '/api/v1/videos' && method === 'GET') {
    const rows = await withUserTransaction(env, user.id, async (client) => {
      const res = await client.query(
        `SELECT v.id, v.connection_id, v.trail_id, v.provider_file_id, v.resource_key, v.web_view_link,
                v.title, v.mime_type, v.duration_ms, v.size_bytes, v.position, v.publication_state,
                v.created_at, v.updated_at,
                EXISTS (
                  SELECT 1 FROM video_shares vs WHERE vs.video_id = v.id AND vs.status = 'active'
                ) AS has_active_share,
                (
                  SELECT vs.access_mode FROM video_shares vs
                   WHERE vs.video_id = v.id AND vs.status = 'active'
                   ORDER BY vs.created_at DESC LIMIT 1
                ) AS share_access_mode
           FROM videos v
          ORDER BY v.position ASC, v.created_at DESC`,
      );
      return res.rows;
    });
    return json({ videos: rows });
  }
  if (pathname === '/api/v1/videos' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if ('error' in parsed) return parsed.error;
    const connectionId = nonEmptyString(parsed.data.connectionId, 64);
    const trailId =
      parsed.data.trailId === null || parsed.data.trailId === undefined
        ? null
        : nonEmptyString(parsed.data.trailId, 64);
    const providerFileId = safeDriveId(parsed.data.providerFileId);
    const title = nonEmptyString(parsed.data.title, 200);
    if (!connectionId || !isUuid(connectionId) || !providerFileId || !title) {
      return json({ error: 'invalid_payload' }, 400);
    }
    if (trailId && !isUuid(trailId)) return json({ error: 'invalid_trail_id' }, 400);
    const resourceKey = nonEmptyString(parsed.data.resourceKey, 255);
    const rawWebViewLink = parsed.data.webViewLink;
    const webViewLink =
      rawWebViewLink === null || rawWebViewLink === undefined || rawWebViewLink === ''
        ? null
        : safeDriveWebViewLink(rawWebViewLink);
    if (
      rawWebViewLink !== null &&
      rawWebViewLink !== undefined &&
      rawWebViewLink !== '' &&
      !webViewLink
    ) {
      return json({ error: 'invalid_web_view_link' }, 400);
    }
    const mimeType = nonEmptyString(parsed.data.mimeType, 120) ?? 'video/webm';
    const durationMs = Math.max(0, Math.floor(Number(parsed.data.durationMs ?? 0) || 0));
    const sizeBytes = Math.max(0, Math.floor(Number(parsed.data.sizeBytes ?? 0) || 0));
    const idempotencyKey = nonEmptyString(parsed.data.idempotencyKey, 128);

    const outcome = await withUserTransaction(env, user.id, async (client) => {
      const connCheck = await client.query('SELECT id FROM drive_connections WHERE id = $1', [
        connectionId,
      ]);
      if (!connCheck.rows[0]) return null;
      if (trailId) {
        const trailCheck = await client.query('SELECT id FROM trails WHERE id = $1', [trailId]);
        if (!trailCheck.rows[0]) return null;
      }

      if (idempotencyKey) {
        const existing = await client.query<{ id: string }>(
          'SELECT id FROM videos WHERE idempotency_key = $1 LIMIT 1',
          [idempotencyKey],
        );
        const existingId = existing.rows[0]?.id;
        if (existingId) {
          const updated = await client.query(
            `UPDATE videos
                SET trail_id = $2,
                    provider_file_id = $3,
                    resource_key = COALESCE($4, resource_key),
                    web_view_link = COALESCE($5, web_view_link),
                    title = $6,
                    mime_type = $7,
                    duration_ms = $8,
                    size_bytes = $9
              WHERE id = $1
              RETURNING id, connection_id, trail_id, provider_file_id, resource_key, web_view_link,
                        title, mime_type, duration_ms, size_bytes, position, publication_state, created_at, updated_at`,
            [
              existingId,
              trailId,
              providerFileId,
              resourceKey,
              webViewLink,
              title,
              mimeType,
              durationMs,
              sizeBytes,
            ],
          );
          return updated.rows[0] ? { status: 200 as const, video: updated.rows[0] } : null;
        }
      }

      const res = await client.query(
        `INSERT INTO videos (
           owner_user_id, connection_id, trail_id, provider_file_id, resource_key, web_view_link,
           title, mime_type, duration_ms, size_bytes, publication_state, idempotency_key
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'private', $11)
         ON CONFLICT (connection_id, provider_file_id)
         DO UPDATE SET title = EXCLUDED.title,
                       trail_id = EXCLUDED.trail_id,
                       resource_key = COALESCE(EXCLUDED.resource_key, videos.resource_key),
                       web_view_link = COALESCE(EXCLUDED.web_view_link, videos.web_view_link)
         RETURNING id, connection_id, trail_id, provider_file_id, resource_key, web_view_link,
                   title, mime_type, duration_ms, size_bytes, position, publication_state, created_at, updated_at`,
        [
          user.id,
          connectionId,
          trailId,
          providerFileId,
          resourceKey,
          webViewLink,
          title,
          mimeType,
          durationMs,
          sizeBytes,
          idempotencyKey,
        ],
      );
      return res.rows[0] ? { status: 201 as const, video: res.rows[0] } : null;
    });
    return outcome
      ? json({ video: outcome.video }, outcome.status)
      : json({ error: 'reference_not_found' }, 404);
  }

  const videoMatch = /^\/api\/v1\/videos\/([^/]+)$/.exec(pathname);
  if (videoMatch) {
    const videoId = videoMatch[1] ?? '';
    if (!isUuid(videoId)) return json({ error: 'invalid_id' }, 400);
    if (method === 'PATCH') {
      const parsed = await readJsonBody(request);
      if ('error' in parsed) return parsed.error;
      const title = nonEmptyString(parsed.data.title, 200);
      const hasTrailId = Object.prototype.hasOwnProperty.call(parsed.data, 'trailId');
      const trailId = hasTrailId
        ? parsed.data.trailId === null
          ? null
          : nonEmptyString(parsed.data.trailId, 64)
        : undefined;
      if (trailId && !isUuid(trailId)) return json({ error: 'invalid_trail_id' }, 400);
      const pubState =
        parsed.data.publicationState === 'private' ||
        parsed.data.publicationState === 'published_anyone' ||
        parsed.data.publicationState === 'published_restricted' ||
        parsed.data.publicationState === 'unavailable'
          ? parsed.data.publicationState
          : null;
      const position =
        typeof parsed.data.position === 'number' && Number.isFinite(parsed.data.position)
          ? Math.max(0, Math.floor(parsed.data.position))
          : null;

      const row = await withUserTransaction(env, user.id, async (client) => {
        if (hasTrailId && trailId) {
          const trailCheck = await client.query('SELECT id FROM trails WHERE id = $1', [trailId]);
          if (!trailCheck.rows[0]) return null;
        }
        const res = await client.query(
          `UPDATE videos
              SET title = COALESCE($2, title),
                  trail_id = CASE WHEN $3::boolean THEN $4::uuid ELSE trail_id END,
                  publication_state = COALESCE($5, publication_state),
                  position = COALESCE($6, position)
            WHERE id = $1
            RETURNING id, connection_id, trail_id, provider_file_id, resource_key, web_view_link,
                      title, mime_type, duration_ms, size_bytes, position, publication_state, created_at, updated_at`,
          [videoId, title, hasTrailId, trailId ?? null, pubState, position],
        );
        return res.rows[0] ?? null;
      });
      return row ? json({ video: row }) : json({ error: 'not_found' }, 404);
    }
    if (method === 'DELETE') {
      const deleted = await withUserTransaction(env, user.id, async (client) => {
        const res = await client.query('DELETE FROM videos WHERE id = $1 RETURNING id', [videoId]);
        return (res.rowCount ?? 0) > 0;
      });
      return deleted ? json({ ok: true }) : json({ error: 'not_found' }, 404);
    }
  }

  // Video Share
  const videoShareMatch = /^\/api\/v1\/videos\/([^/]+)\/share$/.exec(pathname);
  if (videoShareMatch) {
    const videoId = videoShareMatch[1] ?? '';
    if (!isUuid(videoId)) return json({ error: 'invalid_id' }, 400);
    if (method === 'POST') {
      const parsed = await readJsonBody(request);
      if ('error' in parsed) return parsed.error;
      const accessMode = parsed.data.accessMode === 'restricted' ? 'restricted' : 'anyone';
      const rotate = parsed.data.rotate === true;
      const pubState = accessMode === 'restricted' ? 'published_restricted' : 'published_anyone';
      const rawToken = generateOpaqueToken(32);
      const tokenDigest = await sha256Base64Url(rawToken);
      const share = await withUserTransaction(env, user.id, async (client) => {
        const upd = await client.query(
          'UPDATE videos SET publication_state = $2 WHERE id = $1 RETURNING id',
          [videoId, pubState],
        );
        if (!upd.rows[0]) return null;

        if (!rotate) {
          const existingRes = await client.query<{ id: string }>(
            `SELECT id FROM video_shares
              WHERE video_id = $1 AND status = 'active'
              ORDER BY created_at DESC LIMIT 1`,
            [videoId],
          );
          const existingId = existingRes.rows[0]?.id;
          if (existingId) {
            await client.query(
              'UPDATE video_shares SET access_mode = $2 WHERE id = $1',
              [existingId, accessMode],
            );
            return {
              status: 200 as const,
              data: {
                id: existingId,
                token: null,
                shareUrl: null,
                accessMode,
                updatedExisting: true,
              },
            };
          }
        }

        await client.query(
          "UPDATE video_shares SET status = 'revoked', revoked_at = now() WHERE video_id = $1 AND status = 'active'",
          [videoId],
        );
        const created = await client.query<{ id: string }>(
          `INSERT INTO video_shares (owner_user_id, video_id, token_digest, access_mode, status)
           VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [user.id, videoId, tokenDigest, accessMode],
        );
        const shareId = created.rows[0]?.id;
        return shareId
          ? {
              status: 201 as const,
              data: {
                id: shareId,
                token: rawToken,
                shareUrl: `${url.origin}/v/${rawToken}`,
                accessMode,
                updatedExisting: false,
              },
            }
          : null;
      });
      return share ? json({ share: share.data }, share.status) : json({ error: 'not_found' }, 404);
    }
    if (method === 'DELETE') {
      await withUserTransaction(env, user.id, async (client) => {
        await client.query(
          "UPDATE video_shares SET status = 'revoked', revoked_at = now() WHERE video_id = $1 AND status = 'active'",
          [videoId],
        );
        await client.query('DELETE FROM trail_share_videos WHERE video_id = $1', [videoId]);
        await client.query("UPDATE videos SET publication_state = 'private' WHERE id = $1", [videoId]);
      });
      return json({ ok: true });
    }
  }

  // Personal Library & Saved References (zero raw share_token storage / no N+1)
  if (pathname === '/api/v1/library' && method === 'GET') {
    const data = await withUserTransaction(env, user.id, async (client) => {
      const plRes = await client.query<{
        id: string;
        title: string;
        created_at: string;
        updated_at: string;
      }>('SELECT id, title, created_at, updated_at FROM playlists ORDER BY created_at DESC');
      const itemsRes = await client.query<{
        id: string;
        playlist_id: string;
        target_kind: 'video_share' | 'trail_share';
        alias: string | null;
        resolved_title: string | null;
        position: number;
        share_active: boolean;
      }>(
        `SELECT id, playlist_id, target_kind, alias, resolved_title, position, share_active
           FROM list_user_playlist_items()`,
      );

      const items = itemsRes.rows.map((item) => ({
        id: item.id,
        playlistId: item.playlist_id,
        targetKind: item.target_kind,
        alias: item.alias,
        resolvedTitle: item.resolved_title,
        position: item.position,
        shareActive: Boolean(item.share_active),
      }));

      return plRes.rows.map((p) => ({
        id: p.id,
        title: p.title,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
        items: items.filter((i) => i.playlistId === p.id),
      }));
    });
    return json({ playlists: data });
  }

  const libraryResolveMatch = /^\/api\/v1\/library\/items\/([^/]+)\/resolve$/.exec(pathname);
  if (libraryResolveMatch && method === 'GET') {
    const itemId = libraryResolveMatch[1] ?? '';
    if (!isUuid(itemId)) return json({ error: 'invalid_id' }, 400);
    const rows = await withUserTransaction(env, user.id, async (client) => {
      const res = await client.query<{
        target_kind: 'video_share' | 'trail_share';
        share_id: string;
        trail_id: string | null;
        trail_title: string | null;
        access_mode: string;
        video_id: string;
        video_title: string;
        mime_type: string;
        duration_ms: number;
        provider_file_id: string;
        resource_key: string | null;
        web_view_link: string | null;
        publication_state: string;
        video_position: number;
      }>('SELECT * FROM resolve_saved_playlist_item($1)', [itemId]);
      return res.rows;
    });
    const first = rows[0];
    if (!first) return json({ error: 'not_found' }, 404);
    if (first.target_kind === 'video_share') {
      return json({
        kind: 'video',
        video: {
          id: first.video_id,
          title: first.video_title,
          mimeType: first.mime_type,
          durationMs: first.duration_ms,
          accessMode: first.access_mode,
          publicationState: first.publication_state,
          embedUrl: buildEmbedUrl(first.provider_file_id, first.resource_key),
          webViewLink: buildDriveFallbackLink(first.provider_file_id, first.web_view_link),
        },
      });
    }
    return json({
      kind: 'trail',
      trail: {
        id: first.trail_id ?? '',
        title: first.trail_title ?? '',
        accessMode: first.access_mode,
        videos: rows.map((r) => ({
          id: r.video_id,
          title: r.video_title,
          mimeType: r.mime_type,
          durationMs: r.duration_ms,
          position: r.video_position,
          embedUrl: buildEmbedUrl(r.provider_file_id, r.resource_key),
          webViewLink: buildDriveFallbackLink(r.provider_file_id, r.web_view_link),
        })),
      },
    });
  }

  if (pathname === '/api/v1/library/save' && method === 'POST') {
    const rl = await checkPublicRateLimit(request, env, 'rekfy-lib-save', user.id);
    if (rl === 'limited') {
      return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' });
    }
    if (rl === 'error') {
      return json({ error: 'service_unavailable' }, 503);
    }

    const parsed = await readJsonBody(request);
    if ('error' in parsed) return parsed.error;
    const kind =
      parsed.data.kind === 'video' || parsed.data.kind === 'trail' ? parsed.data.kind : null;
    const token = nonEmptyString(parsed.data.token, 128);
    const alias = nonEmptyString(parsed.data.alias, 200);
    const requestedPlaylistId = nonEmptyString(parsed.data.playlistId, 64);
    if (!kind || !token || token.length < 16) {
      return json({ error: 'invalid_payload' }, 400);
    }
    if (requestedPlaylistId && !isUuid(requestedPlaylistId)) {
      return json({ error: 'invalid_playlist_id' }, 400);
    }

    const digest = await sha256Base64Url(token);
    const outcome = await withUserTransaction(env, user.id, async (client) => {
      let shareId: string | null = null;
      let resolvedTitle = '';
      if (kind === 'video') {
        const res = await client.query<{ share_id: string; title: string }>(
          'SELECT share_id, title FROM resolve_public_video_share($1)',
          [digest],
        );
        const row = res.rows[0];
        if (!row) return { status: 404 as const };
        shareId = row.share_id;
        resolvedTitle = row.title;
      } else {
        const res = await client.query<{ share_id: string; trail_title: string }>(
          'SELECT share_id, trail_title FROM resolve_public_trail_share($1) LIMIT 1',
          [digest],
        );
        const row = res.rows[0];
        if (!row) return { status: 404 as const };
        shareId = row.share_id;
        resolvedTitle = row.trail_title;
      }

      let playlistId = requestedPlaylistId;
      if (playlistId) {
        const check = await client.query('SELECT id FROM playlists WHERE id = $1', [playlistId]);
        if (!check.rows[0]) return { status: 404 as const };
      } else {
        const existingPl = await client.query<{ id: string }>(
          'SELECT id FROM playlists ORDER BY created_at ASC LIMIT 1',
        );
        if (existingPl.rows[0]?.id) {
          playlistId = existingPl.rows[0].id;
        } else {
          const createdPl = await client.query<{ id: string }>(
            'INSERT INTO playlists (owner_user_id, title) VALUES ($1, $2) RETURNING id',
            [user.id, 'Meus treinamentos'],
          );
          playlistId = createdPl.rows[0]?.id ?? null;
        }
      }
      if (!playlistId || !shareId) return { status: 500 as const };

      const targetKind = kind === 'video' ? 'video_share' : 'trail_share';
      const insertSql =
        kind === 'video'
          ? `INSERT INTO playlist_items (
               owner_user_id, playlist_id, target_kind, video_share_id, share_token, alias, resolved_title
             ) VALUES ($1, $2, $3, $4, NULL, $5, $6)
             ON CONFLICT (playlist_id, video_share_id) WHERE video_share_id IS NOT NULL
             DO UPDATE SET alias = COALESCE(EXCLUDED.alias, playlist_items.alias),
                           resolved_title = EXCLUDED.resolved_title,
                           share_token = NULL
             RETURNING id, playlist_id, target_kind, alias, resolved_title, position`
          : `INSERT INTO playlist_items (
               owner_user_id, playlist_id, target_kind, trail_share_id, share_token, alias, resolved_title
             ) VALUES ($1, $2, $3, $4, NULL, $5, $6)
             ON CONFLICT (playlist_id, trail_share_id) WHERE trail_share_id IS NOT NULL
             DO UPDATE SET alias = COALESCE(EXCLUDED.alias, playlist_items.alias),
                           resolved_title = EXCLUDED.resolved_title,
                           share_token = NULL
             RETURNING id, playlist_id, target_kind, alias, resolved_title, position`;

      const saved = await client.query<{
        id: string;
        playlist_id: string;
        target_kind: 'video_share' | 'trail_share';
        alias: string | null;
        resolved_title: string | null;
        position: number;
      }>(insertSql, [user.id, playlistId, targetKind, shareId, alias, resolvedTitle]);
      const row = saved.rows[0];
      return {
        status: 201 as const,
        item: row
          ? {
              id: row.id,
              playlistId: row.playlist_id,
              targetKind: row.target_kind,
              alias: row.alias,
              resolvedTitle: row.resolved_title,
              position: row.position,
              shareActive: true,
            }
          : null,
      };
    });

    if (outcome.status === 404) return json({ error: 'not_found' }, 404);
    if (outcome.status !== 201) return json({ error: 'save_failed' }, 500);
    return json({ item: outcome.item }, 201);
  }

  const playlistItemMatch = /^\/api\/v1\/playlists\/([^/]+)\/items\/([^/]+)$/.exec(pathname);
  if (playlistItemMatch) {
    const playlistId = playlistItemMatch[1] ?? '';
    const itemId = playlistItemMatch[2] ?? '';
    if (!isUuid(playlistId) || !isUuid(itemId)) return json({ error: 'invalid_id' }, 400);
    if (method === 'PATCH') {
      const parsed = await readJsonBody(request);
      if ('error' in parsed) return parsed.error;
      const alias = parsed.data.alias === null ? null : nonEmptyString(parsed.data.alias, 200);
      const hasAlias = Object.prototype.hasOwnProperty.call(parsed.data, 'alias');
      const position =
        typeof parsed.data.position === 'number' && Number.isFinite(parsed.data.position)
          ? Math.max(0, Math.floor(parsed.data.position))
          : null;
      const row = await withUserTransaction(env, user.id, async (client) => {
        const res = await client.query(
          `UPDATE playlist_items
              SET alias = CASE WHEN $3::boolean THEN $4 ELSE alias END,
                  position = COALESCE($5, position)
            WHERE id = $1 AND playlist_id = $2
            RETURNING id, playlist_id, target_kind, alias, resolved_title, position`,
          [itemId, playlistId, hasAlias, alias, position],
        );
        return res.rows[0] ?? null;
      });
      return row ? json({ item: row }) : json({ error: 'not_found' }, 404);
    }
    if (method === 'DELETE') {
      const deleted = await withUserTransaction(env, user.id, async (client) => {
        const res = await client.query(
          'DELETE FROM playlist_items WHERE id = $1 AND playlist_id = $2 RETURNING id',
          [itemId, playlistId],
        );
        return (res.rowCount ?? 0) > 0;
      });
      return deleted ? json({ ok: true }) : json({ error: 'not_found' }, 404);
    }
  }

  // Personal Playlists CRUD
  if (pathname === '/api/v1/playlists' && method === 'GET') {
    const rows = await withUserTransaction(env, user.id, async (client) => {
      const res = await client.query(
        'SELECT id, title, created_at, updated_at FROM playlists ORDER BY created_at DESC',
      );
      return res.rows;
    });
    return json({ playlists: rows });
  }
  if (pathname === '/api/v1/playlists' && method === 'POST') {
    const parsed = await readJsonBody(request);
    if ('error' in parsed) return parsed.error;
    const title = nonEmptyString(parsed.data.title, 200);
    if (!title) return json({ error: 'invalid_payload' }, 400);
    const row = await withUserTransaction(env, user.id, async (client) => {
      const res = await client.query(
        'INSERT INTO playlists (owner_user_id, title) VALUES ($1, $2) RETURNING id, title, created_at, updated_at',
        [user.id, title],
      );
      return res.rows[0];
    });
    return json({ playlist: row }, 201);
  }

  const playlistMatch = /^\/api\/v1\/playlists\/([^/]+)$/.exec(pathname);
  if (playlistMatch) {
    const playlistId = playlistMatch[1] ?? '';
    if (!isUuid(playlistId)) return json({ error: 'invalid_id' }, 400);
    if (method === 'PATCH') {
      const parsed = await readJsonBody(request);
      if ('error' in parsed) return parsed.error;
      const title = nonEmptyString(parsed.data.title, 200);
      if (!title) return json({ error: 'invalid_payload' }, 400);
      const row = await withUserTransaction(env, user.id, async (client) => {
        const res = await client.query(
          'UPDATE playlists SET title = $2 WHERE id = $1 RETURNING id, title, created_at, updated_at',
          [playlistId, title],
        );
        return res.rows[0] ?? null;
      });
      return row ? json({ playlist: row }) : json({ error: 'not_found' }, 404);
    }
    if (method === 'DELETE') {
      const deleted = await withUserTransaction(env, user.id, async (client) => {
        const res = await client.query('DELETE FROM playlists WHERE id = $1 RETURNING id', [playlistId]);
        return (res.rowCount ?? 0) > 0;
      });
      return deleted ? json({ ok: true }) : json({ error: 'not_found' }, 404);
    }
  }

  return json({ error: 'not_found' }, 404);
}

export default {
  async fetch(request: Request, env: RekfyEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, url, env);
      } catch (err) {
        const pgCode =
          err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
        if (pgCode === '23505') {
          return json({ error: 'conflict' }, 409);
        }
        return json({ error: 'internal_error' }, 500);
      }
    }

    // Viewer share routes (/v/:token and /t/:token): serve SPA shell with noindex/no-store.
    if (pathname.startsWith('/v/') || pathname.startsWith('/t/')) {
      const assetReq = new Request(new URL('/index.html', url.origin), { method: 'GET' });
      const assetRes = await env.ASSETS.fetch(assetReq);
      const headers = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
      for (const [k, v] of Object.entries(PRIVATE_NOINDEX_HEADERS)) headers.set(k, v);
      return new Response(assetRes.body, { status: assetRes.status, headers });
    }

    // BBC-style SSR Blog, RSS, dynamic sitemap and R2 media proxy.
    const blogRes = await handleBlogRequest(request, env, url);
    if (blogRes) {
      return blogRes;
    }

    const res = await env.ASSETS.fetch(request);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    if (env.ENV_NAME !== 'production') {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    return new Response(res.body, { status: res.status, headers });
  },
};
