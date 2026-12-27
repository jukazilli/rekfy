import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'screens');
const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const require = createRequire(import.meta.url);
const sharp = require('c:/projetos/7venbox/packages/media/node_modules/sharp');
const { chromium } = require(
  'c:/projetos/7venbox/node_modules/.pnpm/playwright@1.66.1/node_modules/playwright',
);

const DEMO_USER = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'juliano@satortenet.com',
  displayName: 'Juliano · Implantação',
  emailVerified: true,
};

const DEMO_CONNECTION = {
  id: '11111111-1111-4111-8111-111111111111',
  google_account_ref: 'demo-drive-ref',
  root_folder_id: 'root-rekfy-demo',
  unassigned_folder_id: 'unassigned-rekfy-demo',
  status: 'active',
};

const DEMO_TRAILS = [
  {
    id: 'trail-fiscal',
    connection_id: DEMO_CONNECTION.id,
    folder_id: 'folder-fiscal',
    title: 'Implantação ERP · Módulo Fiscal',
    status: 'active',
    video_count: 4,
    has_active_share: true,
    share_access_mode: 'anyone',
  },
  {
    id: 'trail-pdv',
    connection_id: DEMO_CONNECTION.id,
    folder_id: 'folder-pdv',
    title: 'Suporte N1 · PDV e Caixa',
    status: 'active',
    video_count: 3,
    has_active_share: true,
    share_access_mode: 'anyone',
  },
  {
    id: 'trail-onboarding',
    connection_id: DEMO_CONNECTION.id,
    folder_id: 'folder-onboarding',
    title: 'Onboarding de Clientes',
    status: 'active',
    video_count: 5,
    has_active_share: true,
    share_access_mode: 'anyone',
  },
  {
    id: 'trail-financeiro',
    connection_id: DEMO_CONNECTION.id,
    folder_id: 'folder-financeiro',
    title: 'Rotinas Financeiras',
    status: 'active',
    video_count: 3,
    has_active_share: false,
    share_access_mode: null,
  },
  {
    id: 'trail-fechamento',
    connection_id: DEMO_CONNECTION.id,
    folder_id: 'folder-fechamento',
    title: 'Fechamento Mensal',
    status: 'active',
    video_count: 2,
    has_active_share: false,
    share_access_mode: null,
  },
  {
    id: 'trail-relatorios',
    connection_id: DEMO_CONNECTION.id,
    folder_id: 'folder-relatorios',
    title: 'Relatórios Gerenciais',
    status: 'active',
    video_count: 4,
    has_active_share: true,
    share_access_mode: 'restricted',
  },
];

const DEMO_VIDEOS = [
  {
    id: 'vid-1',
    trail_id: 'trail-fiscal',
    connection_id: DEMO_CONNECTION.id,
    provider_file_id: 'drv-file-1',
    resource_key: null,
    title: '01 · Cadastro de clientes e dados fiscais',
    mime_type: 'video/mp4',
    size_bytes: 42_500_000,
    duration_ms: 252_000,
    position: 0,
    publication_state: 'published_anyone',
    web_view_link: 'https://drive.google.com/file/d/drv-file-1/view',
    has_active_share: true,
    share_access_mode: 'anyone',
  },
  {
    id: 'vid-2',
    trail_id: 'trail-fiscal',
    connection_id: DEMO_CONNECTION.id,
    provider_file_id: 'drv-file-2',
    resource_key: null,
    title: '02 · Emissão de pedido de venda e desconto',
    mime_type: 'video/mp4',
    size_bytes: 58_100_000,
    duration_ms: 368_000,
    position: 1,
    publication_state: 'published_anyone',
    web_view_link: 'https://drive.google.com/file/d/drv-file-2/view',
    has_active_share: true,
    share_access_mode: 'anyone',
  },
  {
    id: 'vid-3',
    trail_id: 'trail-fiscal',
    connection_id: DEMO_CONNECTION.id,
    provider_file_id: 'drv-file-3',
    resource_key: null,
    title: '03 · Geração de NF-e e envio ao cliente',
    mime_type: 'video/mp4',
    size_bytes: 49_800_000,
    duration_ms: 315_000,
    position: 2,
    publication_state: 'published_anyone',
    web_view_link: 'https://drive.google.com/file/d/drv-file-3/view',
    has_active_share: true,
    share_access_mode: 'anyone',
  },
  {
    id: 'vid-4',
    trail_id: 'trail-pdv',
    connection_id: DEMO_CONNECTION.id,
    provider_file_id: 'drv-file-4',
    resource_key: null,
    title: '04 · Fechamento de caixa e conferência',
    mime_type: 'video/mp4',
    size_bytes: 34_200_000,
    duration_ms: 214_000,
    position: 0,
    publication_state: 'published_anyone',
    web_view_link: 'https://drive.google.com/file/d/drv-file-4/view',
    has_active_share: true,
    share_access_mode: 'anyone',
  },
];

const DEMO_PUBLIC_TRAIL = {
  id: 'trail-fiscal',
  title: 'Implantação ERP · Módulo Fiscal',
  accessMode: 'anyone',
  videos: [
    {
      id: 'vid-1',
      title: 'Cadastro de clientes e dados fiscais',
      mimeType: 'video/mp4',
      durationMs: 252_000,
      position: 0,
      embedUrl: 'https://drive.google.com/file/d/drv-file-1/preview',
      webViewLink: 'https://drive.google.com/file/d/drv-file-1/view',
    },
    {
      id: 'vid-2',
      title: 'Emissão de pedido de venda e desconto',
      mimeType: 'video/mp4',
      durationMs: 368_000,
      position: 1,
      embedUrl: 'https://drive.google.com/file/d/drv-file-2/preview',
      webViewLink: 'https://drive.google.com/file/d/drv-file-2/view',
    },
    {
      id: 'vid-3',
      title: 'Geração de NF-e e envio ao cliente',
      mimeType: 'video/mp4',
      durationMs: 315_000,
      position: 2,
      embedUrl: 'https://drive.google.com/file/d/drv-file-3/preview',
      webViewLink: 'https://drive.google.com/file/d/drv-file-3/view',
    },
    {
      id: 'vid-4',
      title: 'Fechamento de caixa e conferência',
      mimeType: 'video/mp4',
      durationMs: 214_000,
      position: 3,
      embedUrl: 'https://drive.google.com/file/d/drv-file-4/preview',
      webViewLink: 'https://drive.google.com/file/d/drv-file-4/view',
    },
  ],
};

const DRIVE_PREVIEW_HTML = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
  body { background: #0c1421; color: #f1f5f9; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .top { padding: 14px 18px; display: flex; align-items: center; justify-content: space-between; background: linear-gradient(180deg, rgba(0,0,0,.65), transparent); font-size: 13px; }
  .badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: rgba(15,23,42,.75); border: 1px solid rgba(255,255,255,.12); font-size: 11px; color: #cbd5e1; }
  .canvas { flex: 1; display: grid; grid-template-columns: 160px 1fr; margin: 6px 26px 14px; border-radius: 10px; overflow: hidden; border: 1px solid rgba(148,163,184,.2); background: #f8fafc; color: #1e293b; box-shadow: 0 24px 60px rgba(0,0,0,.5); }
  .side { background: #182638; color: #cbd5e1; padding: 16px 14px; display: grid; align-content: start; gap: 10px; font-size: 12px; }
  .side b { color: #fff; font-size: 14px; margin-bottom: 6px; }
  .side .act { background: rgba(217,67,61,.18); color: #fecaca; padding: 6px 9px; border-radius: 6px; }
  .main { padding: 18px 20px; display: grid; align-content: start; gap: 14px; }
  .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; }
  .hdr h2 { font-size: 16px; }
  .btn { background: #087968; color: #fff; padding: 6px 12px; border-radius: 6px; font-size: 11px; font-weight: 600; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
  .kpi small { color: #64748b; font-size: 10px; display: block; }
  .kpi strong { font-size: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
  th { background: #f1f5f9; color: #475569; font-weight: 600; }
  .focus { outline: 2px solid #d9433d; outline-offset: -2px; background: #fff2f1; border-radius: 4px; }
  .pill { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 600; background: #e6f4f0; color: #087968; }
  .controls { height: 48px; padding: 0 20px; display: flex; align-items: center; gap: 14px; background: linear-gradient(0deg, rgba(0,0,0,.85), rgba(0,0,0,.25)); font-size: 12px; }
  .bar { flex: 1; height: 4px; border-radius: 99px; background: rgba(255,255,255,.22); overflow: hidden; }
  .bar span { display: block; width: 38%; height: 100%; background: #d9433d; }
</style>
</head>
<body>
  <div class="top">
    <strong>01 · Cadastro de clientes e dados fiscais.mp4</strong>
    <span class="badge">Google Drive · 1080p</span>
  </div>
  <div class="canvas">
    <div class="side">
      <b>ERP · Fiscal</b>
      <span>Visão geral</span>
      <span class="act">Clientes</span>
      <span>Pedidos</span>
      <span>Notas fiscais</span>
      <span>Financeiro</span>
    </div>
    <div class="main">
      <div class="hdr">
        <h2>Clientes cadastrados</h2>
        <span class="btn">+ Novo cliente</span>
      </div>
      <div class="kpis">
        <div class="kpi"><small>Ativos no mês</small><strong>1.284</strong></div>
        <div class="kpi"><small>NF-e autorizadas</small><strong>412</strong></div>
        <div class="kpi"><small>Pendências fiscais</small><strong>3</strong></div>
      </div>
      <table>
        <thead><tr><th>Razão social</th><th>CNPJ / IE</th><th>Regime</th><th>Status</th></tr></thead>
        <tbody>
          <tr><td>Comercial Aurora Ltda</td><td>12.345.678/0001-90</td><td>Simples Nacional</td><td><span class="pill">Validado</span></td></tr>
          <tr class="focus"><td>Distribuidora Sul Brasil</td><td>48.920.114/0001-22</td><td>Lucro Presumido</td><td><span class="pill">Validado</span></td></tr>
          <tr><td>Mercantil Horizonte ME</td><td>29.401.883/0001-05</td><td>Simples Nacional</td><td><span class="pill">Validado</span></td></tr>
        </tbody>
      </table>
    </div>
  </div>
  <div class="controls">
    <span>▶</span>
    <span>01:36</span>
    <div class="bar"><span></span></div>
    <span>04:12</span>
    <span>1×</span>
  </div>
</body>
</html>`;

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

async function compressAndSave(pngBuffer, name) {
  const avifPath = path.join(OUT_DIR, `${name}.avif`);
  const webpPath = path.join(OUT_DIR, `${name}.webp`);

  const avifBuf = await sharp(pngBuffer)
    .resize(1280, 800, { fit: 'cover', position: 'top' })
    .avif({ quality: 54, effort: 4 })
    .toBuffer();

  const webpBuf = await sharp(pngBuffer)
    .resize(1280, 800, { fit: 'cover', position: 'top' })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();

  await fs.writeFile(avifPath, avifBuf);
  await fs.writeFile(webpPath, webpBuf);

  return {
    name,
    avifBytes: avifBuf.byteLength,
    webpBytes: webpBuf.byteLength,
  };
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const server = spawn('pnpm', ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT,
    shell: true,
    stdio: 'ignore',
  });

  let browser;
  try {
    await waitForServer(BASE_URL);
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1.5,
      locale: 'pt-BR',
    });
    const page = await context.newPage();

    await page.route('**/api/v1/**', async (route) => {
      const url = new URL(route.request().url());
      const p = url.pathname;
      const fulfill = (obj) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify(obj),
        });

      if (p === '/api/v1/health') {
        return fulfill({ ok: true, service: 'rekfy', env: 'production', db: 'connected', rekfyAppRole: true, ssoBound: true });
      }
      if (p === '/api/v1/auth/me') {
        return fulfill({ authenticated: true, user: DEMO_USER, ssoBound: true });
      }
      if (p === '/api/v1/drive-connections') {
        return fulfill({ connections: [DEMO_CONNECTION] });
      }
      if (p === '/api/v1/trails') {
        return fulfill({ trails: DEMO_TRAILS });
      }
      if (p === '/api/v1/videos') {
        return fulfill({ videos: DEMO_VIDEOS });
      }
      if (p === '/api/v1/library') {
        return fulfill({ playlists: [] });
      }
      if (p === '/api/v1/public/trails/demo-implantacao') {
        return fulfill({ trail: DEMO_PUBLIC_TRAIL });
      }
      return fulfill({});
    });

    await page.route('https://drive.google.com/file/d/*/preview*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: DRIVE_PREVIEW_HTML,
      });
    });

    const targets = [
      { name: 'gravador', route: '/gravar', waitFor: 'text=Configurar captura' },
      { name: 'trilhas', route: '/trilhas', waitFor: 'text=Implantação ERP · Módulo Fiscal' },
      { name: 'player', route: '/t/demo-implantacao', waitFor: 'text=Cadastro de clientes e dados fiscais' },
      { name: 'espaco', route: '/inicio', waitFor: 'text=Seu espaço de trabalho' },
    ];

    const results = [];
    for (const target of targets) {
      await page.goto(`${BASE_URL}${target.route}`, { waitUntil: 'networkidle' });
      await page.waitForSelector(target.waitFor, { timeout: 10000 });
      await page.waitForTimeout(350);
      const pngBuffer = await page.screenshot({ fullPage: false });
      const stats = await compressAndSave(pngBuffer, target.name);
      results.push(stats);
    }

    console.log('CAPTURED_SCREENS:');
    for (const r of results) {
      console.log(
        `  ${r.name}: avif=${(r.avifBytes / 1024).toFixed(1)}KB, webp=${(r.webpBytes / 1024).toFixed(1)}KB`,
      );
    }
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
    if (process.platform === 'win32' && server.pid) {
      spawn('taskkill', ['/pid', String(server.pid), '/f', '/t'], { stdio: 'ignore' });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
