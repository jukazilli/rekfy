import { describe, expect, it, vi } from 'vitest';
import worker, { sanitizeReturnTo, type RekfyEnv } from '../index';

function makeEnv(overrides: Partial<RekfyEnv> = {}): RekfyEnv {
  return {
    ASSETS: {
      fetch: vi.fn().mockResolvedValue(new Response('<html>ok</html>', { status: 200 })),
    } as unknown as Fetcher,
    ENV_NAME: 'staging',
    PRODUCT_ID: 'rekfy',
    __dbRunner: async (_userId, fn) =>
      fn({
        query: vi.fn().mockResolvedValue({
          rows: [{ ok: 1, role_name: 'rekfy_app' }],
          rowCount: 1,
        }),
      }),
    ...overrides,
  };
}

describe('Rekfy Worker', () => {
  it('returns healthy status with rekfy_app role verified', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/health'),
      makeEnv(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.db).toBe('connected');
    expect(body.rekfyAppRole).toBe(true);
  });

  it('rejects unauthenticated access to protected CRUD routes with 401', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/trails'),
      makeEnv(),
    );
    expect(res.status).toBe(401);
  });

  it('rejects cross-origin and headerless POST logout with 403 (strict CSRF)', async () => {
    const resCross = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/auth/logout', {
        method: 'POST',
        headers: { Origin: 'https://evil.example' },
      }),
      makeEnv(),
    );
    expect(resCross.status).toBe(403);

    const resMissing = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/auth/logout', { method: 'POST' }),
      makeEnv(),
    );
    expect(resMissing.status).toBe(403);
  });

  it('returns 429 when public share rate limit is exceeded', async () => {
    const env = makeEnv({
      __dbRunner: async (_userId, fn) =>
        fn({
          query: vi.fn().mockResolvedValue({ rows: [{ ok: false }], rowCount: 1 }),
        }),
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/public/videos/nonexistent-token-123456'),
      env,
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('60');
  });

  it('returns 404 on unknown or revoked public video share', async () => {
    const env = makeEnv({
      __dbRunner: async (_userId, fn) =>
        fn({
          query: vi.fn().mockImplementation((sql: string) =>
            sql.includes('check_public_share_rate_limit')
              ? Promise.resolve({ rows: [{ ok: true }], rowCount: 1 })
              : Promise.resolve({ rows: [], rowCount: 0 }),
          ),
        }),
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/public/videos/nonexistent-token-123456'),
      env,
    );
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('serves /v/:token with noindex and private no-store headers', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/v/some-share-token'),
      makeEnv(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('sanitizes returnTo paths against open redirects', () => {
    expect(sanitizeReturnTo('/gravar')).toBe('/gravar');
    expect(sanitizeReturnTo('/t/abc123')).toBe('/t/abc123');
    expect(sanitizeReturnTo('//evil.com')).toBe('/inicio');
    expect(sanitizeReturnTo('https://evil.com/phish')).toBe('/inicio');
    expect(sanitizeReturnTo('javascript:alert(1)')).toBe('/inicio');
    expect(sanitizeReturnTo(null)).toBe('/inicio');
  });

  it('blocks unauthenticated access to /api/v1/library', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/library'),
      makeEnv(),
    );
    expect(res.status).toBe(401);
  });
});
