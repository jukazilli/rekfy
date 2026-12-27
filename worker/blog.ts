export interface BlogEnv {
  readonly PAINEL_SERVICE?: Fetcher;
  readonly ENV_NAME?: string;
  readonly ADSENSE_CLIENT_ID?: string;
  readonly HUB_URL?: string;
  readonly ACCOUNT_URL?: string;
}

interface CoverMedia {
  readonly coverAvif?: string | null;
  readonly coverWebp?: string | null;
  readonly cardAvif?: string | null;
  readonly cardWebp?: string | null;
}

interface EditorialSource {
  readonly label?: string;
  readonly url?: string;
  readonly checkedAt?: string;
}

interface EditorialFaqItem {
  readonly question?: string;
  readonly answer?: string;
}

interface EditorialArticleSummary {
  readonly slug?: string;
  readonly title?: string;
  readonly category?: string;
  readonly seoDescription?: string;
  readonly excerpt?: string;
  readonly coverMedia?: CoverMedia | null;
  readonly coverAlt?: string;
  readonly publishedAt?: string;
  readonly readingTimeMinutes?: number;
}

interface EditorialArticleDetail extends EditorialArticleSummary {
  readonly authorName?: string;
  readonly reviewerName?: string | null;
  readonly aiAssisted?: boolean;
  readonly adPolicy?: string;
  readonly ctaHref?: string;
  readonly ctaLabel?: string;
  readonly markdownBody?: string;
  readonly sources?: readonly EditorialSource[];
  readonly faqItems?: readonly EditorialFaqItem[];
}

const SITE_ORIGIN = 'https://rekfy.satortenet.com';
const PAINEL_ORIGIN = 'https://painel.satortenet.com';
const PRODUCT_ID = 'rekfy';
const DEFAULT_COVER_AVIF = '/blog-covers/cover-default.avif';
const DEFAULT_COVER_WEBP = '/blog-covers/cover-default.webp';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}${DEFAULT_COVER_WEBP}`;

const ALLOWED_MEDIA_PREFIXES = new Set(['rekfy']);

const ALLOWED_MEDIA_CONTENT_TYPES = new Set([
  'image/avif',
  'image/webp',
  'image/png',
  'image/jpeg',
]);

function isProductionEnv(env: BlogEnv): boolean {
  return env.ENV_NAME === 'production';
}

function getAdsenseClientId(env: BlogEnv): string {
  const raw = typeof env.ADSENSE_CLIENT_ID === 'string' ? env.ADSENSE_CLIENT_ID.trim() : '';
  return /^ca-pub-\d{10,20}$/.test(raw) ? raw : '';
}

function buildBlogCsp(adsenseActive: boolean): string {
  if (adsenseActive) {
    return "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://adservice.google.com https://googleads.g.doubleclick.net https://fundingchoicesmessages.google.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; frame-src https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com https://fundingchoicesmessages.google.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google; connect-src 'self' https://cloudflareinsights.com https://pagead2.googlesyndication.com https://adservice.google.com https://googleads.g.doubleclick.net https://fundingchoicesmessages.google.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
  }
  return "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://cloudflareinsights.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
}

function buildSecurityHeaders(adsenseActive = false): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'X-Permitted-Cross-Domain-Policies': 'none',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': buildBlogCsp(adsenseActive),
  };
}

function buildPublicHtmlHeaders(env: BlogEnv, adsenseActive: boolean): Record<string, string> {
  return {
    ...buildSecurityHeaders(adsenseActive),
    'Content-Type': 'text/html; charset=utf-8',
    'X-Robots-Tag': isProductionEnv(env) ? 'index, follow, max-image-preview:large' : 'noindex, nofollow',
    'Cache-Control': isProductionEnv(env)
      ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600'
      : 'private, no-store',
  };
}

function buildNoindexHtmlHeaders(): Record<string, string> {
  return {
    ...buildSecurityHeaders(false),
    'Content-Type': 'text/html; charset=utf-8',
    'X-Robots-Tag': 'noindex, nofollow',
    'Cache-Control': 'private, no-store',
  };
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}

function normalizeSlugId(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);
}

function sanitizeHref(raw: unknown): string {
  const href = String(raw ?? '').trim();
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  if (href.startsWith('https://') || href.startsWith('http://')) return href;
  return '';
}

function formatDatePtBr(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'America/Sao_Paulo',
    }).format(d);
  } catch {
    return '';
  }
}

function formatRfc822(iso?: string): string {
  try {
    const d = iso ? new Date(iso) : new Date();
    return Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
  } catch {
    return new Date().toUTCString();
  }
}

function renderPicture(
  item: EditorialArticleSummary,
  size: 'cover' | 'card' = 'cover',
  className = 'ed-card__img',
  eager = false,
): string {
  const cover = item.coverMedia ?? null;
  const alt = escapeHtml(item.coverAlt || item.title || 'Capa editorial Rekfy');
  const avif = size === 'card' ? (cover?.cardAvif ?? cover?.coverAvif) : cover?.coverAvif;
  const webp = size === 'card' ? (cover?.cardWebp ?? cover?.coverWebp) : cover?.coverWebp;
  const width = size === 'card' ? 800 : 1600;
  const height = size === 'card' ? 450 : 900;
  const loadAttr = eager ? 'fetchpriority="high"' : 'loading="lazy"';

  const safeAvif = avif ? sanitizeHref(avif) : DEFAULT_COVER_AVIF;
  const safeWebp = webp ? sanitizeHref(webp) : DEFAULT_COVER_WEBP;

  return `<picture>
    ${safeAvif ? `<source type="image/avif" srcset="${escapeHtml(safeAvif)}" />` : ''}
    <source type="image/webp" srcset="${escapeHtml(safeWebp || DEFAULT_COVER_WEBP)}" />
    <img class="${className}" src="${escapeHtml(safeWebp || safeAvif || DEFAULT_COVER_WEBP)}" alt="${alt}" width="${width}" height="${height}" ${loadAttr} decoding="async" />
  </picture>`;
}

function resolveOgImage(coverMedia?: CoverMedia | null): string {
  const webp = coverMedia?.coverWebp ? sanitizeHref(coverMedia.coverWebp) : '';
  if (webp.startsWith('/')) return `${SITE_ORIGIN}${webp}`;
  if (webp.startsWith('https://')) return webp;
  return DEFAULT_OG_IMAGE;
}

function renderInlineMarkdown(escapedLine: string): string {
  let out = escapedLine;
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, rawUrl: string) => {
    const decodedUrl = rawUrl.replaceAll('&amp;', '&');
    const safe = sanitizeHref(decodedUrl);
    if (!safe) return label;
    const isExternal = safe.startsWith('http://') || safe.startsWith('https://');
    const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(safe)}"${extra}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  return out;
}

function renderMarkdownWithToc(
  markdown: string,
  inArticleAdHtml = '',
): { html: string; toc: { id: string; text: string }[] } {
  const lines = String(markdown ?? '').replace(/\r\n/g, '\n').split('\n');
  const toc: { id: string; text: string }[] = [];
  const usedIds = new Set<string>();
  const blocks: string[] = [];

  let i = 0;
  let h2Count = 0;
  let adInserted = false;

  const maybeInsertAd = () => {
    if (inArticleAdHtml && !adInserted && h2Count === 2) {
      blocks.push(inArticleAdHtml);
      adInserted = true;
    }
  };

  while (i < lines.length) {
    const rawLine = lines[i] ?? '';
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (/^```/.test(line)) {
      i += 1;
      const codeLines: string[] = [];
      while (i < lines.length && !/^```/.test((lines[i] ?? '').trim())) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length && /^```/.test((lines[i] ?? '').trim())) {
        i += 1;
      }
      blocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      blocks.push('<hr />');
      i += 1;
      continue;
    }

    // Markdown table
    if (
      line.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|/.test((lines[i + 1] ?? '').trim())
    ) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => renderInlineMarkdown(escapeHtml(c.trim())));
      const headerCells = parseCells(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('|')) {
        bodyRows.push(parseCells(lines[i] ?? ''));
        i += 1;
      }
      const thead = `<thead><tr>${headerCells.map((c) => `<th>${c}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
      blocks.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    const h3Match = /^###\s+(.+)$/.exec(line);
    if (h3Match) {
      const headingText = (h3Match[1] ?? '').trim();
      blocks.push(`<h3>${renderInlineMarkdown(escapeHtml(headingText))}</h3>`);
      i += 1;
      continue;
    }

    const h2Match = /^##?\s+(.+)$/.exec(line);
    if (h2Match) {
      maybeInsertAd();
      h2Count += 1;
      const headingText = (h2Match[1] ?? '').trim();
      const baseSlug = normalizeSlugId(headingText) || `secao-${h2Count}`;
      let slugId = baseSlug;
      let suffix = 2;
      while (usedIds.has(slugId)) {
        slugId = `${baseSlug}-${suffix}`;
        suffix += 1;
      }
      usedIds.add(slugId);
      toc.push({ id: slugId, text: headingText });
      blocks.push(
        `<h2 id="${escapeHtml(slugId)}">${renderInlineMarkdown(escapeHtml(headingText))}</h2>`,
      );
      i += 1;
      continue;
    }

    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        `<blockquote><p>${renderInlineMarkdown(escapeHtml(quoteLines.join(' ')))}</p></blockquote>`,
      );
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push(renderInlineMarkdown(escapeHtml((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''))));
        i += 1;
      }
      blocks.push(`<ul>${items.map((it) => `<li>${it}</li>`).join('')}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push(renderInlineMarkdown(escapeHtml((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''))));
        i += 1;
      }
      blocks.push(`<ol>${items.map((it) => `<li>${it}</li>`).join('')}</ol>`);
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = (lines[i] ?? '').trim();
      if (
        cur === '' ||
        /^```/.test(cur) ||
        /^(-{3,}|\*{3,})$/.test(cur) ||
        /^#{1,3}\s+/.test(cur) ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        cur.startsWith('>') ||
        cur.startsWith('|')
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    blocks.push(`<p>${renderInlineMarkdown(escapeHtml(paraLines.join(' ')))}</p>`);
  }

  return { html: blocks.join('\n'), toc };
}

function renderAdSlot(clientId: string, kind: 'banner' | 'inarticle' = 'banner'): string {
  if (!clientId) return '';
  const minHeight = kind === 'inarticle' ? '250px' : '90px';
  const format = kind === 'inarticle' ? 'fluid' : 'horizontal';
  const layoutAttr = kind === 'inarticle' ? ' data-ad-layout="in-article"' : '';
  return `<aside class="ad-slot ad-slot--${kind}" aria-label="Publicidade" style="min-height:${minHeight}">
    <span class="ad-slot__label">Publicidade</span>
    <ins class="adsbygoogle" style="display:block;min-height:${minHeight};text-align:center;" data-ad-client="${escapeHtml(clientId)}" data-ad-format="${format}"${layoutAttr} data-full-width-responsive="true"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
  </aside>`;
}

const BLOG_CSS = `
@font-face { font-family: 'Poppins'; font-style: normal; font-weight: 400; font-display: swap; src: url('/fonts/poppins-latin-400-normal.woff2') format('woff2'); }
@font-face { font-family: 'Poppins'; font-style: normal; font-weight: 500; font-display: swap; src: url('/fonts/poppins-latin-500-normal.woff2') format('woff2'); }
@font-face { font-family: 'Poppins'; font-style: normal; font-weight: 600; font-display: swap; src: url('/fonts/poppins-latin-600-normal.woff2') format('woff2'); }
@font-face { font-family: 'Poppins'; font-style: normal; font-weight: 700; font-display: swap; src: url('/fonts/poppins-latin-700-normal.woff2') format('woff2'); }

:root {
  --dark-bg: #0B1320;
  --dark-panel: #101B2D;
  --dark-line: rgba(191, 216, 248, 0.14);
  --dark-ink: #F8FAFC;
  --dark-muted: #CBD5E1;
  --accent: #C93832;
  --accent-soft: #FFF2F1;
  --accent-ink: #A82C26;
  --red: #F04D45;
  --teal: #087968;
  --paper: #FFFFFF;
  --surface: #F6F7F9;
  --ink: #172333;
  --muted: #5A6779;
  --line: #DCE2EA;
  --line-strong: #CBD5E1;
}
*, *::before, *::after { box-sizing: border-box; }
html { background: var(--paper); scroll-behavior: smooth; }
body {
  margin: 0;
  font-family: 'Poppins', system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: var(--ink);
  background: var(--paper);
  line-height: 1.65;
  overflow-x: clip;
  -webkit-font-smoothing: antialiased;
}
img { max-width: 100%; height: auto; display: block; }
a { color: var(--accent-ink); }
:focus-visible { outline: 3px solid #2F6FDE; outline-offset: 2px; }
.skip-link {
  position: absolute; left: 12px; top: -120px; z-index: 90;
  background: var(--paper); color: var(--ink); padding: 10px 16px;
  border-radius: 10px; font-weight: 600; text-decoration: none;
}
.skip-link:focus { top: 12px; }
.wrap { width: min(1180px, calc(100% - 40px)); margin: 0 auto; }

/* Dark glass header matching Wave 1 */
.hdr {
  position: sticky; top: 0; z-index: 50;
  background: rgba(11, 19, 32, 0.92);
  backdrop-filter: saturate(160%) blur(14px);
  -webkit-backdrop-filter: saturate(160%) blur(14px);
  border-bottom: 1px solid var(--dark-line);
  color: var(--dark-ink);
}
.hdr__in {
  min-height: 70px; display: flex; align-items: center;
  justify-content: space-between; gap: 18px;
}
.brand {
  display: inline-flex; align-items: center; gap: 10px;
  color: #FFF; text-decoration: none; flex-shrink: 0;
}
.brand__mark {
  width: 28px; height: 28px; border: 2px solid var(--red); border-radius: 9px;
  display: inline-flex; align-items: center; justify-content: center;
  transform: rotate(-8deg); background: rgba(240, 77, 69, 0.1); flex-shrink: 0;
}
.brand__mark::before {
  content: ''; width: 9px; height: 9px; border-radius: 50%; background: var(--red);
}
.brand__copy { display: flex; flex-direction: column; line-height: 1.02; }
.brand__copy strong { font-size: 22px; font-weight: 700; letter-spacing: -1.1px; color: #FFF; }
.brand__copy strong span { color: var(--red); }
.brand__copy small { font-size: 10px; font-weight: 500; letter-spacing: 0.4px; color: #94A3B8; margin-top: 2px; }
.nav { display: flex; align-items: center; gap: 20px; }
.nav a, .eco-dd summary {
  color: #CBD5E1; text-decoration: none; font-size: 13px; font-weight: 500;
  min-height: 44px; display: inline-flex; align-items: center; gap: 4px;
  cursor: pointer; list-style: none; white-space: nowrap;
}
.nav a[aria-current="page"] { color: #FFF; font-weight: 600; border-bottom: 2px solid var(--red); }
.eco-dd { position: relative; }
.eco-dd summary::-webkit-details-marker { display: none; }
.eco-panel {
  position: absolute; right: -20px; top: calc(100% + 6px); width: 280px;
  background: var(--dark-panel); border: 1px solid rgba(191, 216, 248, 0.18);
  border-radius: 14px; padding: 10px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
  display: grid; gap: 4px; z-index: 60;
}
.eco-panel a {
  display: grid; gap: 1px; padding: 8px 10px; border-radius: 9px;
  text-decoration: none; color: #F8FAFC; min-height: auto;
}
.eco-panel a b { font-size: 13px; }
.eco-panel a small { font-size: 11px; color: #94A3B8; }
.eco-panel__foot {
  margin-top: 4px; padding-top: 8px; border-top: 1px solid var(--dark-line);
  display: flex; justify-content: space-between; font-size: 11px;
}
.eco-panel__foot a { color: #93C5FD; padding: 4px 8px; }
.hdr__actions { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
.hdr__login { color: #E2E8F0; text-decoration: none; font-size: 13px; font-weight: 500; white-space: nowrap; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 40px; padding: 0 18px; border-radius: 10px;
  font-size: 13px; font-weight: 600; text-decoration: none;
  border: 1px solid transparent; cursor: pointer; white-space: nowrap;
}
.btn:active { transform: scale(0.98); }
.btn--primary { background: var(--accent); color: #FFF; }
.btn--secondary { background: var(--paper); color: var(--ink); border-color: var(--line-strong); }
.mob-nav { display: none; }
.mob-nav summary {
  list-style: none; width: 40px; height: 40px; border-radius: 10px;
  border: 1px solid rgba(191, 216, 248, 0.24); background: rgba(255,255,255,0.05);
  color: #F8FAFC; display: grid; place-items: center; cursor: pointer; font-size: 18px;
}
.mob-nav summary::-webkit-details-marker { display: none; }
.mob-drawer {
  position: absolute; left: 0; right: 0; top: 70px; background: #0D1626;
  border-bottom: 1px solid var(--dark-line); padding: 16px 20px 22px;
  display: grid; gap: 6px; z-index: 60;
}
.mob-drawer a {
  color: #F1F5F9; text-decoration: none; font-size: 15px; padding: 9px 6px;
  border-bottom: 1px solid rgba(191, 216, 248, 0.08);
}

/* Editorial masthead */
.blog-mast {
  background: var(--surface); border-bottom: 1px solid var(--line); padding: 38px 0 30px;
}
.blog-mast__eyebrow {
  margin: 0 0 8px; font-size: 11px; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.9px; color: var(--accent-ink);
}
.blog-mast h1 {
  margin: 0 0 10px; font-size: clamp(28px, 3.8vw, 42px);
  line-height: 1.14; letter-spacing: -1px; color: var(--ink); text-wrap: balance;
}
.blog-mast p { margin: 0; max-width: 66ch; color: var(--muted); font-size: 15px; }
.cat-nav { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
.cat-pill {
  display: inline-flex; align-items: center; min-height: 38px;
  padding: 0 16px; border-radius: 999px; background: var(--paper);
  border: 1px solid var(--line-strong); color: var(--ink);
  text-decoration: none; font-size: 13px; font-weight: 500;
}
.cat-pill--active {
  background: var(--ink); border-color: var(--ink); color: #FFF; font-weight: 600;
}

/* BBC Newsroom 3-column grid */
.blog-main { padding: 36px 0 64px; }
.bbc-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr) minmax(0, 0.82fr);
  gap: 28px; align-items: start;
}
.bbc-grid--compact { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
.bbc-secondary { display: grid; gap: 24px; }
.ed-card { display: flex; flex-direction: column; gap: 10px; color: var(--ink); text-decoration: none; }
.ed-card__img {
  width: 100%; aspect-ratio: 16 / 9; object-fit: cover;
  border-radius: 12px; background: var(--surface); border: 1px solid var(--line);
}
.ed-card__kicker {
  margin: 0; font-size: 11px; font-weight: 700;
  color: var(--accent-ink); letter-spacing: 0.4px; text-transform: uppercase;
}
.ed-card__title {
  margin: 0; font-size: 17px; line-height: 1.3;
  font-weight: 600; letter-spacing: -0.3px; color: var(--ink);
}
.ed-card__title--lead {
  font-size: clamp(22px, 2.4vw, 30px); line-height: 1.2; letter-spacing: -0.6px;
}
.ed-card__summary { margin: 0; font-size: 14px; line-height: 1.58; color: var(--muted); }
.ed-card__meta { margin: 0; font-size: 12px; color: var(--muted); }
.bbc-rail { border-left: 1px solid var(--line); padding-left: 24px; }
.bbc-rail__heading {
  margin: 0 0 10px; font-size: 15px; font-weight: 700;
  padding-bottom: 10px; border-bottom: 2px solid var(--ink);
}
.bbc-rail__list { list-style: none; margin: 0; padding: 0; display: grid; }
.bbc-rail__item { border-bottom: 1px solid var(--line); }
.bbc-rail__item:last-child { border-bottom: 0; }
.bbc-rail__link { display: grid; gap: 4px; padding: 13px 0; text-decoration: none; color: var(--ink); }
.bbc-rail__title { font-size: 14px; font-weight: 600; line-height: 1.34; }

.blog-feed { margin-top: 44px; border-top: 2px solid var(--ink); padding-top: 24px; }
.blog-feed h2 { margin: 0 0 20px; font-size: 20px; letter-spacing: -0.3px; }
.feed-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }

/* CTA + Ecosystem bands */
.cta-band {
  margin-top: 48px; padding: 30px; border-radius: 18px;
  background: linear-gradient(135deg, #0B1320 0%, #182638 100%);
  color: #FFF; display: grid; grid-template-columns: minmax(0, 1fr) auto;
  gap: 24px; align-items: center;
}
.cta-band h2 { margin: 0 0 8px; font-size: clamp(20px, 2.2vw, 25px); line-height: 1.24; color: #FFF; }
.cta-band p { margin: 0; color: #CBD5E1; max-width: 54ch; font-size: 14px; }
.cta-band__actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; }
.cta-band .btn--secondary { background: rgba(255,255,255,0.08); color: #FFF; border-color: rgba(255,255,255,0.24); }

.eco-strip {
  margin-top: 28px; padding: 22px; border-radius: 14px;
  background: var(--surface); border: 1px solid var(--line);
  display: grid; gap: 14px;
}
.eco-strip h2 { margin: 0; font-size: 15px; color: var(--ink); }
.eco-strip__grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.eco-strip__card {
  display: grid; gap: 4px; padding: 14px; border-radius: 10px;
  background: var(--paper); border: 1px solid var(--line);
  text-decoration: none; color: var(--ink);
}
.eco-strip__card strong { font-size: 14px; color: var(--ink); }
.eco-strip__card small { font-size: 12px; color: var(--muted); }

/* Ad slots (reserved height for CLS < 0.1) */
.ad-slot {
  margin: 28px 0; padding: 10px 12px; background: var(--surface);
  border: 1px dashed var(--line-strong); border-radius: 12px;
  display: grid; gap: 6px; align-content: center;
}
.ad-slot__label {
  font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px;
  color: var(--muted); text-align: center;
}

/* Article page */
.article-wrap { width: min(820px, calc(100% - 40px)); margin: 0 auto; padding: 28px 0 64px; }
.breadcrumb {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  font-size: 12px; color: var(--muted); margin-bottom: 18px;
}
.breadcrumb a { color: var(--accent-ink); text-decoration: none; }
.article-head { display: grid; gap: 12px; margin-bottom: 24px; }
.article-kicker {
  margin: 0; font-size: 11px; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.8px; color: var(--accent-ink);
}
.article-head h1 {
  margin: 0; font-size: clamp(26px, 3.6vw, 40px);
  line-height: 1.16; letter-spacing: -0.9px; color: var(--ink); text-wrap: balance;
}
.article-excerpt { margin: 0; font-size: 16px; line-height: 1.62; color: var(--muted); }
.byline {
  display: flex; flex-wrap: wrap; gap: 8px 18px; align-items: center;
  padding: 13px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line);
  font-size: 13px; color: var(--muted);
}
.byline strong { color: var(--ink); }
.cover-figure { margin: 22px 0; }
.cover-img {
  width: 100%; aspect-ratio: 16 / 9; object-fit: cover;
  border-radius: 14px; border: 1px solid var(--line); background: var(--surface);
}
.cover-figure figcaption { margin-top: 8px; font-size: 12px; color: var(--muted); }
.toc {
  margin: 22px 0; padding: 18px 22px; background: var(--surface);
  border: 1px solid var(--line); border-radius: 12px;
}
.toc h2 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.6px; color: var(--ink); }
.toc ol { margin: 0; padding-left: 20px; display: grid; gap: 4px; }
.toc a { font-size: 14px; text-decoration: none; color: var(--accent-ink); }

.prose { max-width: 68ch; font-size: 16px; line-height: 1.76; color: #1E293B; }
.prose h2 {
  margin: 34px 0 12px; font-size: clamp(21px, 2.2vw, 26px);
  line-height: 1.26; color: var(--ink); letter-spacing: -0.4px; scroll-margin-top: 90px;
}
.prose h3 { margin: 24px 0 10px; font-size: 18px; color: var(--ink); }
.prose p { margin: 0 0 18px; }
.prose ul, .prose ol { margin: 0 0 20px; padding-left: 24px; display: grid; gap: 8px; }
.prose blockquote {
  margin: 24px 0; padding: 14px 18px; border-left: 4px solid var(--accent);
  background: var(--surface); border-radius: 0 10px 10px 0; color: var(--ink);
}
.prose blockquote p { margin: 0; }
.prose code {
  background: var(--surface); padding: 2px 6px; border-radius: 6px;
  font-size: 0.9em; border: 1px solid var(--line);
}
.prose pre {
  margin: 22px 0; padding: 16px 18px; border-radius: 12px;
  background: #0B1320; color: #E2E8F0; overflow-x: auto;
  font-size: 13px; line-height: 1.6; border: 1px solid rgba(191, 216, 248, 0.16);
}
.prose pre code {
  background: transparent; border: 0; padding: 0; color: inherit; font-size: inherit;
}
.prose hr {
  border: 0; border-top: 1px solid var(--line); margin: 32px 0;
}
.table-wrap { overflow-x: auto; margin: 22px 0; }
.prose table { width: 100%; border-collapse: collapse; font-size: 14px; }
.prose th, .prose td { padding: 10px 12px; border: 1px solid var(--line); text-align: left; }
.prose th { background: var(--surface); color: var(--ink); font-weight: 600; }

.faq-sec { margin-top: 38px; padding-top: 26px; border-top: 1px solid var(--line); }
.faq-sec h2 { margin: 0 0 14px; font-size: 21px; color: var(--ink); }
.faq-item { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 10px; background: var(--paper); }
.faq-item summary {
  cursor: pointer; padding: 15px 18px; font-weight: 600; color: var(--ink);
  list-style: none; display: flex; justify-content: space-between; align-items: center; gap: 12px;
}
.faq-item summary::-webkit-details-marker { display: none; }
.faq-item summary::after { content: '+'; font-size: 20px; color: var(--accent); flex-shrink: 0; }
.faq-item[open] summary::after { content: '−'; }
.faq-item p { margin: 0; padding: 0 18px 16px; color: var(--muted); font-size: 14px; line-height: 1.65; }

.sources-sec {
  margin-top: 34px; padding: 20px 22px; background: var(--surface);
  border-radius: 12px; border: 1px solid var(--line);
}
.sources-sec h2 { margin: 0 0 10px; font-size: 15px; color: var(--ink); }
.sources-sec ul { margin: 0; padding-left: 20px; display: grid; gap: 6px; font-size: 13px; }
.sources-sec span { color: var(--muted); }

.related-sec { margin-top: 44px; padding-top: 28px; border-top: 2px solid var(--ink); }
.related-sec h2 { margin: 0 0 20px; font-size: 20px; }
.related-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }

.empty-box {
  padding: 40px 24px; background: var(--surface); border: 1px solid var(--line);
  border-radius: 16px; text-align: center; display: grid; gap: 12px; justify-items: center;
}

/* 4-column dark footer matching Wave 1 */
.ftr {
  background: #09101C; color: #CBD5E1;
  border-top: 1px solid rgba(191, 216, 248, 0.1); padding: 50px 0 28px;
}
.ftr__grid {
  display: grid; grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr)); gap: 28px;
}
.ftr__about { font-size: 13px; color: #94A3B8; line-height: 1.65; max-width: 34ch; margin: 12px 0 0; }
.ftr h3 {
  font-size: 12px; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.7px; color: #F8FAFC; margin: 0 0 12px;
}
.ftr ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.ftr ul a { color: #94A3B8; text-decoration: none; font-size: 13px; }
.ftr__soon { color: #94A3B8; font-size: 13px; }
.ftr__bottom {
  margin-top: 34px; padding-top: 18px; border-top: 1px solid rgba(191, 216, 248, 0.1);
  display: flex; justify-content: space-between; align-items: center;
  gap: 14px; flex-wrap: wrap; font-size: 12px; color: #94A3B8;
}
.ftr__bottom span { font-weight: 600; color: #94A3B8; }
.ftr__bottom p { margin: 0; }

/* Hover strictly gated to fine pointers */
@media (hover: hover) and (pointer: fine) {
  .nav a:hover, .eco-dd summary:hover, .ftr ul a:hover { color: #FFF; }
  .eco-panel a:hover { background: rgba(255, 255, 255, 0.06); }
  .ed-card:hover .ed-card__title, .bbc-rail__link:hover .bbc-rail__title { color: var(--accent-ink); text-decoration: underline; }
  .cat-pill:hover { border-color: var(--ink); }
  .eco-strip__card:hover { border-color: var(--accent); }
  .btn--primary:hover { filter: brightness(1.06); }
}

@media (max-width: 1020px) {
  .bbc-grid { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
  .bbc-rail { grid-column: 1 / -1; border-left: 0; border-top: 1px solid var(--line); padding-left: 0; padding-top: 22px; }
  .feed-grid, .related-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 900px) {
  .nav, .hdr__actions .hdr__login, .hdr__actions .btn { display: none; }
  .mob-nav { display: block; }
  .cta-band { grid-template-columns: 1fr; }
  .cta-band__actions { justify-content: flex-start; }
  .eco-strip__grid { grid-template-columns: 1fr; }
  .ftr__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .wrap, .article-wrap { width: calc(100% - 28px); }
  .bbc-grid, .bbc-grid--compact, .feed-grid, .related-grid, .ftr__grid { grid-template-columns: 1fr; }
  .cta-band { padding: 22px 18px; }
  .cta-band__actions .btn { width: 100%; }
}
`;

function renderHeader(hubUrl: string, accountUrl: string): string {
  return `<header class="hdr">
    <div class="wrap hdr__in">
      <a class="brand" href="/" aria-label="rekfy. satortenet — início">
        <span class="brand__mark" aria-hidden="true"></span>
        <span class="brand__copy">
          <strong>rekfy<span>.</span></strong>
          <small>satortenet</small>
        </span>
      </a>
      <nav class="nav" aria-label="Navegação principal">
        <a href="/#telas">Por dentro</a>
        <a href="/#simulador">Simulador</a>
        <a href="/#comparativo">Comparativo</a>
        <a href="/blog" aria-current="page">Blog</a>
        <a href="/#duvidas">Dúvidas</a>
        <details class="eco-dd">
          <summary>Ferramentas ▾</summary>
          <div class="eco-panel" role="region" aria-label="Ferramentas Satortenet">
            <a href="${escapeHtml(hubUrl)}" rel="noopener noreferrer"><b>Satortenet</b><small>Hub central do ecossistema</small></a>
            <a href="https://tic.satortenet.com" rel="noopener noreferrer"><b>Tic</b><small>Horas, dias úteis, prazos e escalas</small></a>
            <a href="https://sellmyfitpenpal.satortenet.com" rel="noopener noreferrer"><b>MyFitPenPal</b><small>Rotina de saúde, TACO e treinos</small></a>
            <div class="eco-panel__foot">
              <a href="${escapeHtml(hubUrl)}" rel="noopener noreferrer">Explorar Hub</a>
              <a href="${escapeHtml(accountUrl)}" rel="noopener noreferrer">Minha conta</a>
            </div>
          </div>
        </details>
      </nav>
      <div class="hdr__actions">
        <a class="hdr__login" href="/api/v1/auth/login?returnTo=%2Finicio">Entrar</a>
        <a class="btn btn--primary" href="/gravar">Gravar tela</a>
      </div>
      <details class="mob-nav">
        <summary aria-label="Abrir menu">☰</summary>
        <nav class="mob-drawer" aria-label="Menu mobile">
          <a href="/#telas">Por dentro</a>
          <a href="/#simulador">Simulador de trilha</a>
          <a href="/#comparativo">Comparativo</a>
          <a href="/blog">Blog</a>
          <a href="/#duvidas">Dúvidas</a>
          <a href="https://tic.satortenet.com" rel="noopener noreferrer">Tic · Tempo e equipes</a>
          <a href="https://sellmyfitpenpal.satortenet.com" rel="noopener noreferrer">MyFitPenPal</a>
          <a href="${escapeHtml(hubUrl)}" rel="noopener noreferrer">Hub Satortenet</a>
          <a href="/gravar" class="btn btn--primary" style="margin-top:8px;">Gravar tela agora</a>
        </nav>
      </details>
    </div>
  </header>`;
}

function renderFooter(hubUrl: string, accountUrl: string): string {
  return `<footer class="ftr">
    <div class="wrap">
      <div class="ftr__grid">
        <div>
          <a class="brand" href="/" aria-label="rekfy. satortenet — início">
            <span class="brand__mark" aria-hidden="true"></span>
            <span class="brand__copy">
              <strong>rekfy<span>.</span></strong>
              <small>satortenet</small>
            </span>
          </a>
          <p class="ftr__about">
            Gravador de tela online para suporte técnico, implantação de sistemas e treinamento de clientes. Seus vídeos permanecem no seu Google Drive.
          </p>
        </div>
        <div>
          <h3>Rekfy</h3>
          <ul>
            <li><a href="/gravar">Gravar tela</a></li>
            <li><a href="/#telas">Por dentro</a></li>
            <li><a href="/#simulador">Simulador de trilha</a></li>
            <li><a href="/#comparativo">Comparativo</a></li>
            <li><a href="/inicio">Meu espaço</a></li>
          </ul>
        </div>
        <div>
          <h3>Ferramentas Satortenet</h3>
          <ul>
            <li><a href="${escapeHtml(hubUrl)}" rel="noopener noreferrer">Hub Satortenet</a></li>
            <li><a href="https://tic.satortenet.com" rel="noopener noreferrer">Tic · Tempo e equipes</a></li>
            <li><a href="https://sellmyfitpenpal.satortenet.com" rel="noopener noreferrer">MyFitPenPal · Rotina e saúde</a></li>
            <li><a href="${escapeHtml(accountUrl)}" rel="noopener noreferrer">Minha conta Satortenet</a></li>
            <li><span class="ftr__soon">Linka · em breve</span></li>
            <li><span class="ftr__soon">Festi · em breve</span></li>
          </ul>
        </div>
        <div>
          <h3>Conteúdo e legal</h3>
          <ul>
            <li><a href="/blog">Blog Rekfy</a></li>
            <li><a href="/blog/rss.xml">Feed RSS</a></li>
            <li><a href="/privacidade">Política de Privacidade</a></li>
            <li><a href="/termos">Termos de Uso</a></li>
            <li><a href="${escapeHtml(hubUrl)}/contato" rel="noopener noreferrer">Contato</a></li>
          </ul>
        </div>
      </div>
      <div class="ftr__bottom">
        <span>satortenet.com · Ecossistema Rekfy</span>
        <p>A Rekfy não hospeda arquivos de vídeo. Armazenamento e permissões seguem o Google Drive do proprietário.</p>
      </div>
    </div>
  </footer>`;
}

function renderDocument(params: {
  readonly env: BlogEnv;
  readonly title: string;
  readonly description: string;
  readonly canonical: string;
  readonly ogType?: 'website' | 'article';
  readonly ogImage?: string;
  readonly publishedTime?: string;
  readonly robots?: string;
  readonly jsonLdBlocks?: readonly unknown[];
  readonly adsenseClientId?: string;
  readonly bodyHtml: string;
}): string {
  const hubUrl = params.env.HUB_URL?.trim() || 'https://satortenet.com';
  const accountUrl = params.env.ACCOUNT_URL?.trim() || 'https://account.satortenet.com';
  const robots =
    params.robots ??
    (isProductionEnv(params.env) ? 'index,follow,max-image-preview:large' : 'noindex,nofollow');
  const adsenseHead = params.adsenseClientId
    ? `<meta name="google-adsense-account" content="${escapeHtml(params.adsenseClientId)}" />
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(params.adsenseClientId)}" crossorigin="anonymous"></script>`
    : '';
  const ldHtml = (params.jsonLdBlocks ?? [])
    .map((block) => `<script type="application/ld+json">${safeJsonLd(block)}</script>`)
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(params.title)}</title>
  <meta name="description" content="${escapeHtml(params.description)}" />
  <meta name="robots" content="${escapeHtml(robots)}" />
  <link rel="canonical" href="${escapeHtml(params.canonical)}" />
  <link rel="alternate" type="application/rss+xml" title="Blog Rekfy RSS" href="${SITE_ORIGIN}/blog/rss.xml" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta property="og:type" content="${escapeHtml(params.ogType ?? 'website')}" />
  <meta property="og:locale" content="pt_BR" />
  <meta property="og:site_name" content="Rekfy · Satortenet" />
  <meta property="og:url" content="${escapeHtml(params.canonical)}" />
  <meta property="og:title" content="${escapeHtml(params.title)}" />
  <meta property="og:description" content="${escapeHtml(params.description)}" />
  <meta property="og:image" content="${escapeHtml(params.ogImage ?? DEFAULT_OG_IMAGE)}" />
  ${params.publishedTime ? `<meta property="article:published_time" content="${escapeHtml(params.publishedTime)}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(params.title)}" />
  <meta name="twitter:description" content="${escapeHtml(params.description)}" />
  <meta name="twitter:image" content="${escapeHtml(params.ogImage ?? DEFAULT_OG_IMAGE)}" />
  <meta name="theme-color" content="#0B1320" />
  ${adsenseHead}
  ${ldHtml}
  <style>${BLOG_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
  ${renderHeader(hubUrl, accountUrl)}
  <main id="conteudo">
    ${params.bodyHtml}
  </main>
  ${renderFooter(hubUrl, accountUrl)}
</body>
</html>`;
}

function renderEcosystemStrip(hubUrl: string): string {
  return `<section class="eco-strip" aria-labelledby="eco-strip-title">
    <h2 id="eco-strip-title">Explore outras ferramentas do ecossistema Satortenet</h2>
    <div class="eco-strip__grid">
      <a class="eco-strip__card" href="https://tic.satortenet.com" rel="noopener noreferrer">
        <strong>Tic</strong>
        <small>Horas trabalhadas, dias úteis, prazos e escalas de equipe.</small>
      </a>
      <a class="eco-strip__card" href="https://sellmyfitpenpal.satortenet.com" rel="noopener noreferrer">
        <strong>MyFitPenPal</strong>
        <small>Rotina de saúde, alimentação TACO/TBCA, medidas e treinos.</small>
      </a>
      <a class="eco-strip__card" href="${escapeHtml(hubUrl)}" rel="noopener noreferrer">
        <strong>Hub Satortenet</strong>
        <small>Conheça todas as ferramentas conectadas pela mesma conta.</small>
      </a>
    </div>
  </section>`;
}

async function fetchFromPainel(env: BlogEnv, apiPath: string, method = 'GET'): Promise<Response> {
  const req = new Request(`${PAINEL_ORIGIN}${apiPath}`, {
    method,
    headers: { Accept: 'application/json' },
  });
  if (env.PAINEL_SERVICE && typeof env.PAINEL_SERVICE.fetch === 'function') {
    return env.PAINEL_SERVICE.fetch(req);
  }
  return fetch(req);
}

function renderNotFoundPage(env: BlogEnv, message: string): Response {
  const bodyHtml = `<div class="article-wrap">
    <div class="empty-box">
      <h1>Conteúdo não encontrado</h1>
      <p>${escapeHtml(message)}</p>
      <div class="cta-band__actions">
        <a class="btn btn--primary" href="/blog">Voltar ao Blog</a>
        <a class="btn btn--secondary" href="/gravar">Gravar tela</a>
      </div>
    </div>
  </div>`;
  return new Response(
    renderDocument({
      env,
      title: 'Página não encontrada | Blog Rekfy',
      description: 'O conteúdo solicitado não foi encontrado no Blog Rekfy.',
      canonical: `${SITE_ORIGIN}/blog`,
      robots: 'noindex,nofollow',
      bodyHtml,
    }),
    { status: 404, headers: buildNoindexHtmlHeaders() },
  );
}

async function handleBlogIndex(env: BlogEnv, url: URL): Promise<Response> {
  const activeCategory = (url.searchParams.get('categoria') ?? '').trim();
  const qs = activeCategory
    ? `?category=${encodeURIComponent(activeCategory)}&limit=40`
    : '?limit=40';

  let articles: EditorialArticleSummary[] = [];
  let categories: string[] = [];
  let upstreamError = false;

  try {
    const res = await fetchFromPainel(env, `/api/v1/public/editorial/${PRODUCT_ID}/articles${qs}`);
    if (res.ok) {
      const data = (await res.json()) as {
        articles?: EditorialArticleSummary[];
        categories?: string[];
      };
      articles = Array.isArray(data.articles) ? data.articles : [];
      categories = Array.isArray(data.categories) ? data.categories : [];
    } else {
      upstreamError = true;
    }
  } catch {
    upstreamError = true;
  }

  const hubUrl = env.HUB_URL?.trim() || 'https://satortenet.com';
  const adsenseClientId = getAdsenseClientId(env);
  const canonical = activeCategory
    ? `${SITE_ORIGIN}/blog?categoria=${encodeURIComponent(activeCategory)}`
    : `${SITE_ORIGIN}/blog`;

  const lead = articles[0] ?? null;
  const secondary = articles.slice(1, 3);
  const rail = articles.slice(3, 8);
  const extra = articles.slice(8);

  const categoryPills = [
    `<a class="cat-pill${!activeCategory ? ' cat-pill--active' : ''}" href="/blog"${!activeCategory ? ' aria-current="page"' : ''}>Todos</a>`,
    ...categories.map((cat) => {
      const isActive = activeCategory.toLowerCase() === String(cat).toLowerCase();
      return `<a class="cat-pill${isActive ? ' cat-pill--active' : ''}" href="/blog?categoria=${encodeURIComponent(cat)}"${isActive ? ' aria-current="page"' : ''}>${escapeHtml(cat)}</a>`;
    }),
  ].join('\n');

  let contentHtml = '';
  if (!lead) {
    contentHtml = `<div class="empty-box">
      <h2>${upstreamError ? 'Central editorial temporariamente indisponível' : 'Em breve os primeiros guias por aqui'}</h2>
      <p>${
        upstreamError
          ? 'Não foi possível carregar os artigos agora. Tente novamente em instantes.'
          : 'Estamos publicando guias práticos sobre gravação de tela, suporte técnico assíncrono e organização de trilhas no Google Drive.'
      }</p>
      <div class="cta-band__actions">
        <a class="btn btn--primary" href="/gravar">Começar a gravar tela</a>
        <a class="btn btn--secondary" href="/#simulador">Simular trilha no Drive</a>
      </div>
    </div>`;
  } else {
    const gridClass = rail.length > 0 ? 'bbc-grid' : 'bbc-grid bbc-grid--compact';
    contentHtml = `<div class="${gridClass}">
      <article>
        <a class="ed-card" href="/blog/${escapeHtml(lead.slug)}">
          ${renderPicture(lead, 'cover', 'ed-card__img', true)}
          <p class="ed-card__kicker">${escapeHtml(lead.category || 'Geral')}</p>
          <h2 class="ed-card__title ed-card__title--lead">${escapeHtml(lead.title)}</h2>
          <p class="ed-card__summary">${escapeHtml(lead.excerpt || lead.seoDescription)}</p>
          <p class="ed-card__meta">${escapeHtml(formatDatePtBr(lead.publishedAt))} · ${escapeHtml(lead.readingTimeMinutes ?? 5)} min de leitura</p>
        </a>
      </article>

      ${
        secondary.length > 0
          ? `<div class="bbc-secondary">
              ${secondary
                .map(
                  (art) => `<article>
                <a class="ed-card" href="/blog/${escapeHtml(art.slug)}">
                  ${renderPicture(art, 'card', 'ed-card__img', false)}
                  <p class="ed-card__kicker">${escapeHtml(art.category || 'Geral')}</p>
                  <h2 class="ed-card__title">${escapeHtml(art.title)}</h2>
                  <p class="ed-card__meta">${escapeHtml(formatDatePtBr(art.publishedAt))} · ${escapeHtml(art.readingTimeMinutes ?? 5)} min</p>
                </a>
              </article>`,
                )
                .join('\n')}
            </div>`
          : ''
      }

      ${
        rail.length > 0
          ? `<aside class="bbc-rail" aria-labelledby="rail-heading">
              <h2 id="rail-heading" class="bbc-rail__heading">Mais guias para ler</h2>
              <ul class="bbc-rail__list">
                ${rail
                  .map(
                    (art) => `<li class="bbc-rail__item">
                  <a class="bbc-rail__link" href="/blog/${escapeHtml(art.slug)}">
                    <span class="ed-card__kicker">${escapeHtml(art.category || 'Geral')}</span>
                    <span class="bbc-rail__title">${escapeHtml(art.title)}</span>
                    <span class="ed-card__meta">${escapeHtml(formatDatePtBr(art.publishedAt))} · ${escapeHtml(art.readingTimeMinutes ?? 5)} min</span>
                  </a>
                </li>`,
                  )
                  .join('\n')}
              </ul>
            </aside>`
          : ''
      }
    </div>`;

    if (extra.length > 0) {
      contentHtml += `<section class="blog-feed" aria-labelledby="mais-guias-heading">
        <h2 id="mais-guias-heading">Mais guias publicados</h2>
        <div class="feed-grid">
          ${extra
            .map(
              (art) => `<article>
            <a class="ed-card" href="/blog/${escapeHtml(art.slug)}">
              ${renderPicture(art, 'card', 'ed-card__img', false)}
              <p class="ed-card__kicker">${escapeHtml(art.category || 'Geral')}</p>
              <h3 class="ed-card__title">${escapeHtml(art.title)}</h3>
              <p class="ed-card__summary">${escapeHtml(art.excerpt || art.seoDescription)}</p>
              <p class="ed-card__meta">${escapeHtml(formatDatePtBr(art.publishedAt))} · ${escapeHtml(art.readingTimeMinutes ?? 5)} min</p>
            </a>
          </article>`,
            )
            .join('\n')}
        </div>
      </section>`;
    }
  }

  const isUnavailable = upstreamError && !lead;
  const effectiveAdsenseClientId = isUnavailable ? '' : adsenseClientId;
  const adHtml = effectiveAdsenseClientId ? renderAdSlot(effectiveAdsenseClientId, 'banner') : '';
  const bodyHtml = `<section class="blog-mast">
    <div class="wrap">
      <p class="blog-mast__eyebrow">Blog Rekfy</p>
      <h1>Guias práticos sobre suporte técnico, implantação e vídeos no Drive</h1>
      <p>Conteúdo objetivo para equipes de TI, implantação de ERP e atendimento que explicam sistemas em vídeo sem complicação.</p>
      <nav class="cat-nav" aria-label="Filtrar por categoria">
        ${categoryPills}
      </nav>
    </div>
  </section>
  <section class="blog-main">
    <div class="wrap">
      ${contentHtml}
      ${adHtml}
      <div class="cta-band">
        <div>
          <h2>Explique uma vez. Compartilhe sempre.</h2>
          <p>Grave sua tela direto no navegador, organize treinamentos em pastas reais do Google Drive e envie um único link limpo para seus clientes.</p>
        </div>
        <div class="cta-band__actions">
          <a class="btn btn--primary" href="/gravar">Começar a gravar tela</a>
          <a class="btn btn--secondary" href="/#simulador">Simular trilha no Drive</a>
        </div>
      </div>
      ${renderEcosystemStrip(hubUrl)}
    </div>
  </section>`;

  const jsonLdBlocks = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Blog Rekfy: Suporte Técnico, Implantação e Treinamentos em Vídeo',
      description:
        'Artigos práticos sobre gravação de tela online, trilhas de treinamento e organização de vídeos no Google Drive.',
      url: canonical,
      inLanguage: 'pt-BR',
      publisher: {
        '@type': 'Organization',
        name: 'Rekfy · Satortenet',
        url: SITE_ORIGIN,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_ORIGIN}/blog` },
      ],
    },
  ];

  const html = renderDocument({
    env,
    title: activeCategory
      ? `${activeCategory} | Blog Rekfy`
      : 'Blog Rekfy: guias de suporte técnico, ERP e treinamentos em vídeo',
    description:
      'Guias práticos sobre gravação de tela, onboarding de clientes, suporte assíncrono e organização de treinamentos no Google Drive.',
    canonical,
    robots: isUnavailable ? 'noindex,nofollow' : undefined,
    jsonLdBlocks,
    adsenseClientId: effectiveAdsenseClientId,
    bodyHtml,
  });

  return new Response(html, {
    status: isUnavailable ? 503 : 200,
    headers: isUnavailable
      ? buildNoindexHtmlHeaders()
      : buildPublicHtmlHeaders(env, Boolean(effectiveAdsenseClientId)),
  });
}

async function handleBlogArticle(env: BlogEnv, slug: string): Promise<Response> {
  let payload: {
    article?: EditorialArticleDetail;
    coverMedia?: CoverMedia | null;
    related?: EditorialArticleSummary[];
    publishedAt?: string;
  };

  try {
    const res = await fetchFromPainel(
      env,
      `/api/v1/public/editorial/${PRODUCT_ID}/articles/${encodeURIComponent(slug)}`,
    );
    if (res.status === 404) {
      return renderNotFoundPage(env, 'Não encontramos um artigo publicado com este endereço.');
    }
    if (!res.ok) {
      return new Response('Conteúdo temporariamente indisponível.', {
        status: 503,
        headers: buildNoindexHtmlHeaders(),
      });
    }
    payload = (await res.json()) as typeof payload;
  } catch {
    return new Response('Conteúdo temporariamente indisponível.', {
      status: 503,
      headers: buildNoindexHtmlHeaders(),
    });
  }

  const hubUrl = env.HUB_URL?.trim() || 'https://satortenet.com';
  const article = payload.article ?? {};
  const coverMedia = payload.coverMedia ?? null;
  const related = Array.isArray(payload.related) ? payload.related : [];
  const publishedAt = payload.publishedAt ?? new Date().toISOString();
  const adsenseClientId = getAdsenseClientId(env);
  const adPolicy = String(article.adPolicy ?? 'adsense_standard');
  const canShowAds = adPolicy === 'adsense_standard' && adsenseClientId !== '';
  const inArticleAdHtml = canShowAds ? renderAdSlot(adsenseClientId, 'inarticle') : '';

  const title = String(article.title ?? 'Artigo | Blog Rekfy');
  const category = String(article.category ?? 'Geral');
  const description = String(article.seoDescription ?? article.excerpt ?? '');
  const excerpt = String(article.excerpt ?? article.seoDescription ?? '');
  const authorName = String(article.authorName ?? 'Equipe Editorial Satortenet');
  const reviewerName =
    typeof article.reviewerName === 'string' && article.reviewerName.trim()
      ? article.reviewerName.trim()
      : null;
  const readingTime = typeof article.readingTimeMinutes === 'number' ? article.readingTimeMinutes : 5;
  const sources = Array.isArray(article.sources) ? article.sources : [];
  const faqItems = Array.isArray(article.faqItems) ? article.faqItems : [];
  const canonical = `${SITE_ORIGIN}/blog/${encodeURIComponent(slug)}`;
  const ogImage = resolveOgImage(coverMedia);

  const { html: articleBodyHtml, toc } = renderMarkdownWithToc(
    article.markdownBody ?? '',
    inArticleAdHtml,
  );

  const tocHtml =
    toc.length >= 2
      ? `<nav class="toc" aria-label="Índice do artigo">
          <h2>Neste artigo</h2>
          <ol>${toc.map((t) => `<li><a href="#${escapeHtml(t.id)}">${escapeHtml(t.text)}</a></li>`).join('')}</ol>
        </nav>`
      : '';

  const faqHtml =
    faqItems.length > 0
      ? `<section class="faq-sec" aria-labelledby="faq-artigo-heading">
          <h2 id="faq-artigo-heading">Perguntas frequentes</h2>
          ${faqItems
            .map(
              (f) => `<details class="faq-item">
            <summary>${escapeHtml(f.question)}</summary>
            <p>${escapeHtml(f.answer)}</p>
          </details>`,
            )
            .join('\n')}
        </section>`
      : '';

  const sourcesHtml =
    sources.length > 0
      ? `<section class="sources-sec" aria-labelledby="fontes-heading">
          <h2 id="fontes-heading">Fontes e referências</h2>
          <ul>
            ${sources
              .map((s) => {
                const safeUrl = sanitizeHref(s.url);
                const label = String(s.label || safeUrl || '');
                const checked = s.checkedAt ? ` <span>(verificado em ${escapeHtml(s.checkedAt)})</span>` : '';
                return safeUrl
                  ? `<li><a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>${checked}</li>`
                  : `<li>${escapeHtml(label)}${checked}</li>`;
              })
              .join('\n')}
          </ul>
        </section>`
      : '';

  const relatedHtml =
    related.length > 0
      ? `<section class="related-sec" aria-labelledby="relacionados-heading">
          <h2 id="relacionados-heading">Leia também</h2>
          <div class="related-grid">
            ${related
              .slice(0, 3)
              .map(
                (r) => `<article>
              <a class="ed-card" href="/blog/${escapeHtml(r.slug)}">
                ${renderPicture(r, 'card', 'ed-card__img', false)}
                <p class="ed-card__kicker">${escapeHtml(r.category || 'Geral')}</p>
                <h3 class="ed-card__title">${escapeHtml(r.title)}</h3>
                <p class="ed-card__meta">${escapeHtml(formatDatePtBr(r.publishedAt))} · ${escapeHtml(r.readingTimeMinutes ?? 5)} min</p>
              </a>
            </article>`,
              )
              .join('\n')}
          </div>
        </section>`
      : '';

  const ctaHref = sanitizeHref(article.ctaHref) || '/gravar';
  const ctaLabel = String(article.ctaLabel || 'Começar a gravar tela');

  const bodyHtml = `<article class="article-wrap">
    <nav class="breadcrumb" aria-label="Caminho de navegação">
      <a href="/">Início</a>
      <span aria-hidden="true">/</span>
      <a href="/blog">Blog</a>
      <span aria-hidden="true">/</span>
      <a href="/blog?categoria=${encodeURIComponent(category)}">${escapeHtml(category)}</a>
    </nav>

    <header class="article-head">
      <p class="article-kicker">${escapeHtml(category)}</p>
      <h1>${escapeHtml(title)}</h1>
      ${excerpt ? `<p class="article-excerpt">${escapeHtml(excerpt)}</p>` : ''}
      <div class="byline">
        <span>Por <strong>${escapeHtml(authorName)}</strong></span>
        ${reviewerName ? `<span>Revisão: <strong>${escapeHtml(reviewerName)}</strong></span>` : ''}
        <span>Publicado em ${escapeHtml(formatDatePtBr(publishedAt))}</span>
        <span>${escapeHtml(readingTime)} min de leitura</span>
        ${article.aiAssisted ? '<span>Apoio de IA com revisão editorial</span>' : ''}
      </div>
    </header>

    <figure class="cover-figure">
      ${renderPicture({ ...article, coverMedia }, 'cover', 'cover-img', true)}
      ${article.coverAlt ? `<figcaption>${escapeHtml(article.coverAlt)}</figcaption>` : ''}
    </figure>

    ${tocHtml}

    <div class="prose">
      ${articleBodyHtml}
    </div>

    <div class="cta-band">
      <div>
        <h2>Grave seu próximo tutorial em menos de 1 minuto</h2>
        <p>Sem instalação, com contagem regressiva de 5 segundos e envio direto para Meu Drive / Rekfy.</p>
      </div>
      <div class="cta-band__actions">
        <a class="btn btn--primary" href="${escapeHtml(ctaHref)}">${escapeHtml(ctaLabel)}</a>
        <a class="btn btn--secondary" href="/#simulador">Simular trilha no Drive</a>
      </div>
    </div>

    ${faqHtml}
    ${sourcesHtml}
    ${relatedHtml}
    ${renderEcosystemStrip(hubUrl)}
  </article>`;

  const jsonLdBlocks: unknown[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: title,
      description,
      image: [ogImage],
      datePublished: publishedAt,
      dateModified: publishedAt,
      inLanguage: 'pt-BR',
      author: { '@type': 'Organization', name: authorName },
      publisher: {
        '@type': 'Organization',
        name: 'Rekfy · Satortenet',
        url: SITE_ORIGIN,
      },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_ORIGIN}/blog` },
        {
          '@type': 'ListItem',
          position: 3,
          name: category,
          item: `${SITE_ORIGIN}/blog?categoria=${encodeURIComponent(category)}`,
        },
        { '@type': 'ListItem', position: 4, name: title, item: canonical },
      ],
    },
  ];

  if (faqItems.length > 0) {
    jsonLdBlocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqItems.map((f) => ({
        '@type': 'Question',
        name: String(f.question ?? ''),
        acceptedAnswer: { '@type': 'Answer', text: String(f.answer ?? '') },
      })),
    });
  }

  const html = renderDocument({
    env,
    title: `${title} | Blog Rekfy`,
    description,
    canonical,
    ogType: 'article',
    ogImage,
    publishedTime: publishedAt,
    jsonLdBlocks,
    adsenseClientId: canShowAds ? adsenseClientId : '',
    bodyHtml,
  });

  return new Response(html, {
    status: 200,
    headers: buildPublicHtmlHeaders(env, canShowAds),
  });
}

async function handleSitemapXml(env: BlogEnv): Promise<Response> {
  let articles: EditorialArticleSummary[] = [];
  try {
    const res = await fetchFromPainel(env, `/api/v1/public/editorial/${PRODUCT_ID}/articles?limit=60`);
    if (res.ok) {
      const data = (await res.json()) as { articles?: EditorialArticleSummary[] };
      articles = Array.isArray(data.articles) ? data.articles : [];
    }
  } catch {
    articles = [];
  }

  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    `<url><loc>${SITE_ORIGIN}/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${SITE_ORIGIN}/blog</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`,
    `<url><loc>${SITE_ORIGIN}/privacidade</loc><lastmod>${today}</lastmod><changefreq>yearly</changefreq><priority>0.3</priority></url>`,
    `<url><loc>${SITE_ORIGIN}/termos</loc><lastmod>${today}</lastmod><changefreq>yearly</changefreq><priority>0.3</priority></url>`,
    ...articles
      .filter((art) => typeof art.slug === 'string' && art.slug.length > 0)
      .map((art) => {
        const lastmod = String(art.publishedAt ?? today).slice(0, 10);
        return `<url><loc>${SITE_ORIGIN}/blog/${escapeHtml(art.slug)}</loc><lastmod>${escapeHtml(lastmod)}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`;
      }),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      ...buildSecurityHeaders(false),
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
    },
  });
}

async function handleRssXml(env: BlogEnv): Promise<Response> {
  let articles: EditorialArticleSummary[] = [];
  try {
    const res = await fetchFromPainel(env, `/api/v1/public/editorial/${PRODUCT_ID}/articles?limit=30`);
    if (res.ok) {
      const data = (await res.json()) as { articles?: EditorialArticleSummary[] };
      articles = Array.isArray(data.articles) ? data.articles : [];
    }
  } catch {
    articles = [];
  }

  const items = articles
    .filter((art) => typeof art.slug === 'string' && art.slug.length > 0)
    .map((art) => {
      const link = `${SITE_ORIGIN}/blog/${escapeHtml(art.slug)}`;
      return `<item>
      <title>${escapeHtml(art.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <category>${escapeHtml(art.category || 'Geral')}</category>
      <pubDate>${escapeHtml(formatRfc822(art.publishedAt))}</pubDate>
      <description>${escapeHtml(art.excerpt || art.seoDescription)}</description>
    </item>`;
    })
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Blog Rekfy</title>
    <link>${SITE_ORIGIN}/blog</link>
    <description>Guias práticos sobre gravação de tela online, suporte técnico e treinamentos no Google Drive.</description>
    <language>pt-br</language>
    <atom:link href="${SITE_ORIGIN}/blog/rss.xml" rel="self" type="application/rss+xml" />
    ${items}
  </channel>
</rss>`;

  return new Response(rss, {
    status: 200,
    headers: {
      ...buildSecurityHeaders(false),
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
    },
  });
}

async function handleMediaProxy(request: Request, env: BlogEnv, url: URL): Promise<Response> {
  const rawKey = url.pathname.slice('/media/'.length);
  let key = '';
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    return new Response('Not Found', { status: 404, headers: buildNoindexHtmlHeaders() });
  }
  if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) {
    return new Response('Not Found', { status: 404, headers: buildNoindexHtmlHeaders() });
  }
  const prefix = key.split('/')[0] ?? '';
  if (!ALLOWED_MEDIA_PREFIXES.has(prefix)) {
    return new Response('Not Found', { status: 404, headers: buildNoindexHtmlHeaders() });
  }

  const upstream = await fetchFromPainel(env, `/api/v1/public/media/${key}`, request.method);
  if (!upstream.ok) {
    return new Response('Not Found', { status: 404, headers: buildNoindexHtmlHeaders() });
  }

  const rawContentType = upstream.headers.get('Content-Type') ?? '';
  const mediaType = (rawContentType.split(';')[0] ?? '').trim().toLowerCase();
  if (!ALLOWED_MEDIA_CONTENT_TYPES.has(mediaType)) {
    return new Response('Not Found', { status: 404, headers: buildNoindexHtmlHeaders() });
  }

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: 200,
    headers: {
      'Content-Type': mediaType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}

export async function handleBlogRequest(
  request: Request,
  env: BlogEnv,
  url: URL,
): Promise<Response | null> {
  const { pathname } = url;
  const method = request.method;

  if (pathname.startsWith('/media/') && (method === 'GET' || method === 'HEAD')) {
    return handleMediaProxy(request, env, url);
  }
  if (method !== 'GET' && method !== 'HEAD') {
    return null;
  }
  if (pathname === '/sitemap.xml') {
    return handleSitemapXml(env);
  }
  if (pathname === '/blog/rss.xml') {
    return handleRssXml(env);
  }
  if (pathname === '/blog' || pathname === '/blog/') {
    return handleBlogIndex(env, url);
  }
  const articleMatch = /^\/blog\/([a-z0-9-]+)\/?$/i.exec(pathname);
  if (articleMatch) {
    return handleBlogArticle(env, (articleMatch[1] ?? '').toLowerCase());
  }
  if (pathname.startsWith('/blog/')) {
    return renderNotFoundPage(env, 'O endereço solicitado não foi encontrado no Blog Rekfy.');
  }
  return null;
}
