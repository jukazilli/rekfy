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

  it('sanitizes returnTo paths against open redirects and /api loops', () => {
    expect(sanitizeReturnTo('/gravar')).toBe('/gravar');
    expect(sanitizeReturnTo('/t/abc123')).toBe('/t/abc123');
    expect(sanitizeReturnTo('//evil.com')).toBe('/inicio');
    expect(sanitizeReturnTo('https://evil.com/phish')).toBe('/inicio');
    expect(sanitizeReturnTo('javascript:alert(1)')).toBe('/inicio');
    expect(sanitizeReturnTo('/api')).toBe('/inicio');
    expect(sanitizeReturnTo('/api/v1/auth/login')).toBe('/inicio');
    expect(sanitizeReturnTo(null)).toBe('/inicio');
  });

  it('blocks unauthenticated access to /api/v1/library', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/library'),
      makeEnv(),
    );
    expect(res.status).toBe(401);
  });

  it('fails closed with 503 when public share rate limit DB check errors', async () => {
    const env = makeEnv({
      __dbRunner: async () => {
        throw new Error('db_down');
      },
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/public/videos/nonexistent-token-123456'),
      env,
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('sanitizes malicious webViewLink values on public share responses', async () => {
    const env = makeEnv({
      __dbRunner: async (_userId, fn) =>
        fn({
          query: vi.fn().mockImplementation((sql: string) => {
            if (sql.includes('check_public_share_rate_limit')) {
              return Promise.resolve({ rows: [{ ok: true }], rowCount: 1 });
            }
            return Promise.resolve({
              rows: [
                {
                  share_id: '33333333-3333-4333-8333-333333333333',
                  video_id: '44444444-4444-4444-8444-444444444444',
                  title: 'Demo',
                  mime_type: 'video/mp4',
                  duration_ms: 1000,
                  provider_file_id: '1AbCdEfGhIjKlMnOp',
                  resource_key: null,
                  web_view_link: 'https://evil.example/phish',
                  access_mode: 'anyone',
                  publication_state: 'published_anyone',
                },
              ],
              rowCount: 1,
            });
          }),
        }),
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/public/videos/valid-token-1234567890'),
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { video: { webViewLink: string } };
    expect(body.video.webViewLink).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view');
  });

  it('rejects non-Drive webViewLink on POST /api/v1/videos', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      } as unknown as Fetcher,
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/videos', {
        method: 'POST',
        headers: {
          Cookie: `__Host-satortenet_session=${'x'.repeat(40)}`,
          Origin: 'https://rekfy-staging.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          connectionId: '22222222-2222-4222-8222-222222222222',
          providerFileId: '1AbCdEfGhIjKlMnOp',
          title: 'Video Teste',
          webViewLink: 'https://evil.example/fake-drive',
        }),
      }),
      env,
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('invalid_web_view_link');
  });

  it('enforces rate limit on POST /api/v1/library/save', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      } as unknown as Fetcher,
      __dbRunner: async (_uid, fn) =>
        fn({
          query: vi.fn().mockResolvedValue({ rows: [{ ok: false }], rowCount: 1 }),
        }),
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/library/save', {
        method: 'POST',
        headers: {
          Cookie: `__Host-satortenet_session=${'x'.repeat(40)}`,
          Origin: 'https://rekfy-staging.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ kind: 'video', token: 'a'.repeat(32) }),
      }),
      env,
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('60');
  });

  it('resolves saved library items via authenticated endpoint without raw share_token', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const itemId = '55555555-5555-4555-8555-555555555555';
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      } as unknown as Fetcher,
      __dbRunner: async (_uid, fn) =>
        fn({
          query: vi.fn().mockResolvedValue({
            rows: [
              {
                target_kind: 'video_share',
                share_id: '33333333-3333-4333-8333-333333333333',
                trail_id: null,
                trail_title: null,
                access_mode: 'anyone',
                video_id: '44444444-4444-4444-8444-444444444444',
                video_title: 'Aula Salva',
                mime_type: 'video/mp4',
                duration_ms: 12000,
                provider_file_id: '1AbCdEfGhIjKlMnOp',
                resource_key: null,
                web_view_link: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view',
                publication_state: 'published_anyone',
                video_position: 0,
              },
            ],
            rowCount: 1,
          }),
        }),
    });
    const res = await worker.fetch(
      new Request(`https://rekfy-staging.example/api/v1/library/items/${itemId}/resolve`, {
        headers: { Cookie: `__Host-satortenet_session=${'x'.repeat(40)}` },
      }),
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { kind: string; video: { title: string; webViewLink: string } };
    expect(body.kind).toBe('video');
    expect(body.video.title).toBe('Aula Salva');
    expect(body.video.webViewLink).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view');
  });

  it('catches unexpected API errors and returns JSON 500 with security headers', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      } as unknown as Fetcher,
      __dbRunner: async () => {
        throw new Error('unexpected_boom');
      },
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/trails', {
        headers: { Cookie: `__Host-satortenet_session=${'x'.repeat(40)}` },
      }),
      env,
    );
    expect(res.status).toBe(500);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('internal_error');
  });

  it('returns 409 JSON when Postgres reports unique violation (23505)', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      } as unknown as Fetcher,
      __dbRunner: async () => {
        const err = new Error('duplicate') as Error & { code?: string };
        err.code = '23505';
        throw err;
      },
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/trails', {
        headers: { Cookie: `__Host-satortenet_session=${'x'.repeat(40)}` },
      }),
      env,
    );
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('conflict');
  });

  it('handles OIDC callback exchange network failure safely with redirect', async () => {
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockRejectedValue(new Error('network_error')),
      } as unknown as Fetcher,
    });
    const oidc = encodeURIComponent(
      JSON.stringify({ state: 'state-123', verifier: 'verifier-123', returnTo: '/inicio' }),
    );
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/auth/sso/callback?code=abc&state=state-123', {
        headers: { Cookie: `__Host-satortenet_rekfy_oidc=${oidc}` },
      }),
      env,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('/?auth=exchange_failed');
  });

  it('sets noindex header on staging root /', async () => {
    const res = await worker.fetch(new Request('https://rekfy-staging.example/'), makeEnv());
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('returns active trail share videoIds via GET /api/v1/trails/:id/share', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const trailId = '22222222-2222-4222-8222-222222222222';
    const shareId = '33333333-3333-4333-8333-333333333333';
    const vid1 = '44444444-4444-4444-8444-444444444444';
    const vid2 = '55555555-5555-4555-8555-555555555555';
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      } as unknown as Fetcher,
      __dbRunner: async (_uid, fn) =>
        fn({
          query: vi.fn().mockImplementation((sql: string) => {
            if (sql.includes('FROM trails WHERE id = $1')) {
              return Promise.resolve({ rows: [{ id: trailId }], rowCount: 1 });
            }
            if (sql.includes('FROM trail_shares')) {
              return Promise.resolve({
                rows: [{ id: shareId, access_mode: 'anyone', created_at: '2026-12-27T00:00:00Z' }],
                rowCount: 1,
              });
            }
            return Promise.resolve({
              rows: [{ video_id: vid1 }, { video_id: vid2 }],
              rowCount: 2,
            });
          }),
        }),
    });
    const res = await worker.fetch(
      new Request(`https://rekfy-staging.example/api/v1/trails/${trailId}/share`, {
        headers: { Cookie: `__Host-satortenet_session=${'x'.repeat(40)}` },
      }),
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      activeShare: { id: string; accessMode: string; videoIds: string[] };
    };
    expect(body.activeShare.id).toBe(shareId);
    expect(body.activeShare.videoIds).toEqual([vid1, vid2]);
  });

  it('keeps existing trail share link when rotate=false and rotates when rotate=true', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const trailId = '22222222-2222-4222-8222-222222222222';
    const shareId = '33333333-3333-4333-8333-333333333333';
    const vid1 = '44444444-4444-4444-8444-444444444444';
    const makeAuthEnv = () => {
      const queries: string[] = [];
      const env = makeEnv({
        ACCOUNT_SERVICE: {
          fetch: vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                authenticated: true,
                user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          ),
        } as unknown as Fetcher,
        __dbRunner: async (_uid, fn) =>
          fn({
            query: vi.fn().mockImplementation((sql: string) => {
              queries.push(sql);
              if (sql.includes('FROM trails WHERE id = $1')) {
                return Promise.resolve({ rows: [{ id: trailId }], rowCount: 1 });
              }
              if (sql.includes('FROM videos WHERE trail_id = $1')) {
                return Promise.resolve({ rows: [{ id: vid1 }], rowCount: 1 });
              }
              if (sql.includes('SELECT id FROM trail_shares')) {
                return Promise.resolve({ rows: [{ id: shareId }], rowCount: 1 });
              }
              if (sql.includes('INSERT INTO trail_shares')) {
                return Promise.resolve({ rows: [{ id: '99999999-9999-4999-8999-999999999999' }], rowCount: 1 });
              }
              return Promise.resolve({ rows: [], rowCount: 1 });
            }),
          }),
      });
      return { env, queries };
    };

    // rotate: false -> updates existing active share without revoking
    const stable = makeAuthEnv();
    const resStable = await worker.fetch(
      new Request(`https://rekfy-staging.example/api/v1/trails/${trailId}/share`, {
        method: 'POST',
        headers: {
          Cookie: `__Host-satortenet_session=${'x'.repeat(40)}`,
          Origin: 'https://rekfy-staging.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ accessMode: 'anyone', videoIds: [vid1], rotate: false }),
      }),
      stable.env,
    );
    expect(resStable.status).toBe(200);
    const bodyStable = (await resStable.json()) as {
      share: { id: string; token: string | null; shareUrl: string | null; updatedExisting: boolean };
    };
    expect(bodyStable.share.updatedExisting).toBe(true);
    expect(bodyStable.share.token).toBeNull();
    expect(bodyStable.share.id).toBe(shareId);
    expect(stable.queries.some((q) => q.includes("SET status = 'revoked'"))).toBe(false);

    // rotate: true -> revokes old share and creates a new opaque token
    const rotated = makeAuthEnv();
    const resRotated = await worker.fetch(
      new Request(`https://rekfy-staging.example/api/v1/trails/${trailId}/share`, {
        method: 'POST',
        headers: {
          Cookie: `__Host-satortenet_session=${'x'.repeat(40)}`,
          Origin: 'https://rekfy-staging.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ accessMode: 'anyone', videoIds: [vid1], rotate: true }),
      }),
      rotated.env,
    );
    expect(resRotated.status).toBe(201);
    const bodyRotated = (await resRotated.json()) as {
      share: { id: string; token: string | null; shareUrl: string | null; updatedExisting: boolean };
    };
    expect(bodyRotated.share.updatedExisting).toBe(false);
    expect(typeof bodyRotated.share.token).toBe('string');
    expect(bodyRotated.share.shareUrl).toContain('/t/');
    expect(rotated.queries.some((q) => q.includes("SET status = 'revoked'"))).toBe(true);
  });

  it('updates existing video row on idempotencyKey retry without 23505 conflict', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const connId = '22222222-2222-4222-8222-222222222222';
    const existingVidId = '66666666-6666-4666-8666-666666666666';
    const env = makeEnv({
      ACCOUNT_SERVICE: {
        fetch: vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              authenticated: true,
              user: { id: userId, email: 'u@example.com', displayName: 'U', emailVerified: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      } as unknown as Fetcher,
      __dbRunner: async (_uid, fn) =>
        fn({
          query: vi.fn().mockImplementation((sql: string) => {
            if (sql.includes('FROM drive_connections')) {
              return Promise.resolve({ rows: [{ id: connId }], rowCount: 1 });
            }
            if (sql.includes('FROM videos WHERE idempotency_key')) {
              return Promise.resolve({ rows: [{ id: existingVidId }], rowCount: 1 });
            }
            if (sql.includes('UPDATE videos')) {
              return Promise.resolve({
                rows: [{ id: existingVidId, provider_file_id: 'newDriveFileId123', title: 'Retry' }],
                rowCount: 1,
              });
            }
            throw new Error(`Unexpected SQL: ${sql}`);
          }),
        }),
    });
    const res = await worker.fetch(
      new Request('https://rekfy-staging.example/api/v1/videos', {
        method: 'POST',
        headers: {
          Cookie: `__Host-satortenet_session=${'x'.repeat(40)}`,
          Origin: 'https://rekfy-staging.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          connectionId: connId,
          providerFileId: 'newDriveFileId123',
          title: 'Retry',
          idempotencyKey: 'draft-abc-123',
        }),
      }),
      env,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { video: { id: string; provider_file_id: string } };
    expect(body.video.id).toBe(existingVidId);
    expect(body.video.provider_file_id).toBe('newDriveFileId123');
  });
});
