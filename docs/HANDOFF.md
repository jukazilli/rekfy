# Rekfy — Contexto e passagem atualizada

Data: 27/12/2026 | Responsável: Juliano Pedroso  
Repositório: `https://github.com/jukazilli/rekfy.git` | Produção: `https://rekfy.satortenet.com`

## 1. Produto e arquitetura em produção
Rekfy é a ferramenta web de gravação de tela do ecossistema Satortenet voltada a suporte técnico, implantação de ERP, TI e treinamento de clientes.

- **Frontend:** React 19 + TypeScript + Vite 6 + Static Assets (route code splitting, Poppins self-hosted, regras `:hover` estritamente em `@media (hover: hover) and (pointer: fine)`).
- **Backend:** Cloudflare Worker (`worker/index.ts` e `worker/blog.ts`), Hyperdrive + Neon PostgreSQL (`FORCE ROW LEVEL SECURITY` + role `rekfy_app NOBYPASSRLS`), Service Binding para `satortenet-account` (SSO central PKCE) e `satortenet-painel` (Blog SSR editorial).
- **Custódia de vídeo:** exclusivamente no Google Drive do proprietário (`drive.file`, token mantido somente em memória, upload direto retomável navegador → Google, zero mídia/proxy nos servidores Rekfy).
- **Blog editorial estilo BBC:** SSR em `/blog` e `/blog/:slug`, grade 3 colunas + rail lateral, TOC, tabelas, blocos de código cercados, `<hr />`, FAQ, fontes, JSON-LD, `/blog/rss.xml`, `/sitemap.xml` dinâmico e proxy `/media/rekfy/*` com allowlist de imagem e `CSP: sandbox`. AdSense restrito ao blog (`ca-pub-9055537618348419`, `ads.txt`).

## 2. Banco de dados (Neon PostgreSQL)
Migrations aplicadas em `sa-east-1` (`scripts/db-cli.mjs` com TLS estrito `ssl: true` e normalização LF):
1. `001_rekfy_foundation.sql` — schema base + `FORCE RLS` + `rekfy_app`
2. `002_playlist_share_ref.sql` — campos de biblioteca pessoal
3. `003_security_hardening.sql` — filtro `v.trail_id = t.id`, trigger de limpeza ao mover, rate limit
4. `004_security_compliance.sql` — limpeza de `playlist_items.share_token`, rate limit com DELETE probabilístico, `list_user_playlist_items()` e `resolve_saved_playlist_item(uuid)`

Verificação atual: `pnpm db:verify-rls` → **9/9 PASS** (rollback-only).

## 3. Histórico dos 3 blocos de fechamento (27/12/2026)
- **Bloco 1 (`1ba3bbf`):** segurança do proxy `/media/*`, remoção de `share_token` bruto em `playlist_items`, rate limit fail-closed + `/api/v1/library/save`, allowlist `drive.google.com`/`docs.google.com` para `webViewLink`, `sanitizeReturnTo`, `try/catch` global, `503` sem cache/AdSense, CSP AdSense, `noindex` em staging `/` e `/biblioteca/*`, compliance AdSense/LGPD em `/privacidade` e `/termos`.
- **Bloco 2 (`ff72686`):** `DriveSessionContext` eliminando stale closure na primeira conexão OAuth, aborto seguro sem dessincronizar Neon × Drive quando OAuth é cancelado, patch de duração WebM fatiando apenas os primeiros 64 KB, OPFS com flush a cada 15 chunks, `durationMs` progressivo, `idempotencyKey` sem `23505`, e links estáveis (`GET /api/v1/trails/:id/share`, `rotate: false` por padrão).
- **Bloco 3 (este commit):** arquivar/reativar trilha, ações por aula e reconciliação individual em `TrailDetailView`, busca/filtros em `TrailsView` e `VideosView`, rename/reorder/confirmação em `LibraryView`, modal de destino/alias no `ViewerView`, lista completa de rascunhos em `RecorderView`, tela 404 na SPA, blocos de código cercados e `<hr />` no blog, `pnpm check`, CI GitHub Actions e documentação atualizada.

## 4. Próximos passos operacionais (dependem do responsável)
1. Revisar commits locais dos Blocos 1–3 na `main`, fazer `git push` e deploy em produção (`pnpm cf:deploy:prod`) quando autorizado.
2. Validar manualmente gravações reais de 10–30 min em desktop (Chrome/Edge/Firefox/Safari), upload retomável com queda de rede e conta Google Workspace corporativa.
3. Confirmar status de publicação/verificação OAuth no Google Cloud Console (fora do modo *Testing*).
4. Expandir artigos editoriais e acompanhar a aprovação no painel do Google AdSense.
