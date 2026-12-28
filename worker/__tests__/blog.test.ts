import { describe, expect, it, vi } from 'vitest';
import worker, { type RekfyEnv } from '../index';

const MOCK_ARTICLES = Array.from({ length: 9 }, (_, i) => {
  const n = i + 1;
  return {
    slug: `guia-suporte-video-${n}`,
    title: `Guia prático ${n}: suporte técnico em vídeo`,
    category: n % 2 === 0 ? 'Implantação ERP' : 'Suporte técnico',
    seoDescription: `Resumo editorial do guia ${n} sobre gravação de tela no Google Drive.`,
    excerpt: `Como reduzir chamados repetidos usando trilhas de vídeo organizadas (${n}).`,
    coverAlt: `Capa do guia ${n}`,
    coverMedia: {
      coverAvif: `/media/rekfy/guia-${n}/cover-1600-abcdef123456.avif`,
      coverWebp: `/media/rekfy/guia-${n}/cover-1600-abcdef123456.webp`,
      cardAvif: `/media/rekfy/guia-${n}/card-800-abcdef123456.avif`,
      cardWebp: `/media/rekfy/guia-${n}/card-800-abcdef123456.webp`,
    },
    publishedAt: `2026-12-${String(26 - i).padStart(2, '0')}T12:00:00.000Z`,
    readingTimeMinutes: 4 + (n % 3),
  };
});

function makePainelMock(opts: { adPolicy?: string; titleOverride?: string } = {}): Fetcher {
  return {
    fetch: vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname === '/api/v1/public/editorial/rekfy/articles') {
        const cat = url.searchParams.get('category');
        const filtered = cat
          ? MOCK_ARTICLES.filter((a) => a.category.toLowerCase() === cat.toLowerCase())
          : MOCK_ARTICLES;
        return new Response(
          JSON.stringify({
            categories: ['Implantação ERP', 'Suporte técnico'],
            articles: filtered,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.pathname === '/api/v1/public/editorial/rekfy/articles/guia-suporte-video-1') {
        return new Response(
          JSON.stringify({
            article: {
              ...MOCK_ARTICLES[0],
              title: opts.titleOverride ?? MOCK_ARTICLES[0]?.title,
              authorName: 'Equipe Editorial Satortenet',
              reviewerName: 'Juliano Pedroso',
              adPolicy: opts.adPolicy ?? 'adsense_standard',
              markdownBody: [
                'Introdução direta ao assunto com **destaque** e [link externo](https://satortenet.com).',
                '',
                '## Como estruturar suas pastas',
                'Use `Meu Drive / Rekfy` para separar clientes e módulos.',
                '',
                '## Tabela de referência',
                '| Perfil | Bitrate | Uso |',
                '| --- | --- | --- |',
                '| 720p | 1,8 Mbps | Suporte ERP |',
                '',
                '## Boas práticas finais',
                '- Revise o áudio antes de enviar',
                '- Use contagem regressiva de 5 segundos',
                '',
                '---',
                '',
                '```bash',
                'echo "<script>alert(1)</script>"',
                '```',
              ].join('\n'),
              faqItems: [
                {
                  question: 'Os vídeos ficam no meu Google Drive?',
                  answer: 'Sim, usando o escopo mínimo drive.file.',
                },
              ],
              sources: [
                {
                  label: 'Google Drive API — drive.file',
                  url: 'https://developers.google.com/drive',
                  checkedAt: '2026-12-26',
                },
              ],
            },
            coverMedia: MOCK_ARTICLES[0]?.coverMedia,
            related: MOCK_ARTICLES.slice(1, 4),
            publishedAt: '2026-12-26T12:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.pathname.startsWith('/api/v1/public/editorial/rekfy/articles/')) {
        return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });
      }

      if (url.pathname === '/api/v1/public/media/rekfy/guia/cover-1600-abc123456789.avif') {
        return new Response(new Uint8Array([0, 0, 0, 20]), {
          status: 200,
          headers: { 'Content-Type': 'image/avif' },
        });
      }

      if (url.pathname === '/api/v1/public/media/rekfy/guia/evil.svg') {
        return new Response('<svg onload="alert(1)"></svg>', {
          status: 200,
          headers: { 'Content-Type': 'image/svg+xml' },
        });
      }

      if (url.pathname === '/api/v1/public/media/hub/other/cover.webp') {
        return new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'Content-Type': 'image/webp' },
        });
      }

      return new Response('Not Found', { status: 404 });
    }),
  } as unknown as Fetcher;
}

function makeEnv(overrides: Partial<RekfyEnv> = {}): RekfyEnv {
  return {
    ASSETS: {
      fetch: vi.fn().mockResolvedValue(new Response('<html>spa</html>', { status: 200 })),
    } as unknown as Fetcher,
    PAINEL_SERVICE: makePainelMock(),
    ENV_NAME: 'production',
    PRODUCT_ID: 'rekfy',
    ...overrides,
  };
}

describe('Rekfy BBC-style SSR Blog & Media Proxy', () => {
  it('renders /blog with BBC 3-column grid, rail, feed, AVIF/WebP and production index headers', async () => {
    const res = await worker.fetch(new Request('https://rekfy.satortenet.com/blog'), makeEnv());
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('index, follow, max-image-preview:large');
    const html = await res.text();
    expect(html).toContain('class="bbc-grid"');
    expect(html).toContain('class="bbc-rail"');
    expect(html).toContain('class="feed-grid"');
    expect(html).toContain('CollectionPage');
    expect(html).toContain('type="image/avif"');
    expect(html).not.toContain('adsbygoogle');
  });

  it('sets noindex on /blog in staging environments', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy-staging.workers.dev/blog'),
      makeEnv({ ENV_NAME: 'staging' }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('renders /blog/:slug with TOC, table, FAQ, JSON-LD and escapes XSS payloads', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy.satortenet.com/blog/guia-suporte-video-1'),
      makeEnv({
        PAINEL_SERVICE: makePainelMock({ titleOverride: '<script>alert(1)</script> Guia Seguro' }),
      }),
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('class="toc"');
    expect(html).toContain('<table>');
    expect(html).toContain('<hr />');
    expect(html).toContain('<pre><code>');
    expect(html).toContain('echo &quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot;');
    expect(html).toContain('FAQPage');
    expect(html).toContain('Perguntas frequentes');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('injects AdSense with updated CSP only when ADSENSE_CLIENT_ID is valid and adPolicy allows it', async () => {
    const resAllowed = await worker.fetch(
      new Request('https://rekfy.satortenet.com/blog/guia-suporte-video-1'),
      makeEnv({ ADSENSE_CLIENT_ID: 'ca-pub-1234567890123456' }),
    );
    const csp = resAllowed.headers.get('Content-Security-Policy') ?? '';
    expect(csp).toContain('https://googleads.g.doubleclick.net');
    expect(csp).toContain('https://fundingchoicesmessages.google.com');
    const htmlAllowed = await resAllowed.text();
    expect(htmlAllowed).toContain('adsbygoogle');
    expect(htmlAllowed).toContain('data-ad-layout="in-article"');

    const resBlocked = await worker.fetch(
      new Request('https://rekfy.satortenet.com/blog/guia-suporte-video-1'),
      makeEnv({
        ADSENSE_CLIENT_ID: 'ca-pub-1234567890123456',
        PAINEL_SERVICE: makePainelMock({ adPolicy: 'no_ads' }),
      }),
    );
    const htmlBlocked = await resBlocked.text();
    expect(htmlBlocked).not.toContain('adsbygoogle');
  });

  it('returns 503 no-store noindex without AdSense when upstream painel fails on /blog', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy.satortenet.com/blog'),
      makeEnv({
        ADSENSE_CLIENT_ID: 'ca-pub-1234567890123456',
        PAINEL_SERVICE: {
          fetch: vi.fn().mockResolvedValue(new Response('error', { status: 500 })),
        } as unknown as Fetcher,
      }),
    );
    expect(res.status).toBe(503);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    const html = await res.text();
    expect(html).not.toContain('adsbygoogle');
    expect(html).not.toContain('pagead2.googlesyndication.com');
  });

  it('returns 404 with noindex for unknown articles', async () => {
    const res = await worker.fetch(
      new Request('https://rekfy.satortenet.com/blog/nao-existe'),
      makeEnv(),
    );
    expect(res.status).toBe(404);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
  });

  it('serves dynamic /sitemap.xml and /blog/rss.xml', async () => {
    const smRes = await worker.fetch(
      new Request('https://rekfy.satortenet.com/sitemap.xml'),
      makeEnv(),
    );
    expect(smRes.status).toBe(200);
    expect(smRes.headers.get('Content-Type')).toContain('application/xml');
    const smXml = await smRes.text();
    expect(smXml).toContain('https://rekfy.satortenet.com/blog/guia-suporte-video-1');
    expect(smXml).toContain('https://rekfy.satortenet.com/privacidade/');
    expect(smXml).toContain('https://rekfy.satortenet.com/termos/');

    const rssRes = await worker.fetch(
      new Request('https://rekfy.satortenet.com/blog/rss.xml'),
      makeEnv(),
    );
    expect(rssRes.status).toBe(200);
    expect(rssRes.headers.get('Content-Type')).toContain('application/rss+xml');
    expect(await rssRes.text()).toContain('<title>Blog Rekfy</title>');
  });

  it('proxies valid /media/rekfy/* images with sandbox CSP and blocks SVG, other prefixes and path traversal', async () => {
    const okRes = await worker.fetch(
      new Request('https://rekfy.satortenet.com/media/rekfy/guia/cover-1600-abc123456789.avif'),
      makeEnv(),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(okRes.headers.get('Content-Type')).toBe('image/avif');
    expect(okRes.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox");
    expect(okRes.headers.get('X-Frame-Options')).toBe('DENY');

    const svgRes = await worker.fetch(
      new Request('https://rekfy.satortenet.com/media/rekfy/guia/evil.svg'),
      makeEnv(),
    );
    expect(svgRes.status).toBe(404);

    const otherPrefixRes = await worker.fetch(
      new Request('https://rekfy.satortenet.com/media/hub/other/cover.webp'),
      makeEnv(),
    );
    expect(otherPrefixRes.status).toBe(404);

    const badRes = await worker.fetch(
      new Request('https://rekfy.satortenet.com/media/..%2Fsegredo.avif'),
      makeEnv(),
    );
    expect(badRes.status).toBe(404);
  });
});
