# Rekfy — Gate 1 Validation (Etapa 1)

Data: 26/12/2026 | Branch: `feat/gate1-recorder-drive-poc`

Este documento registra as evidências **automatizadas executadas** e o **roteiro manual pendente** em desktop real + Google Drive real. Nenhuma validação manual foi simulada ou marcada como concluída antecipadamente.

## 1. Base open source importada seletivamente

Ver [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).

- Projeto: `heysagnik/screenREC` (MIT) fixado no SHA `f811128318f76f790695444880d1420d3b0aba69`.
- Módulos adaptados: `codecs.ts`, `mediaStreams.ts`, `streamCombiner.ts`, `backgroundRenderer.worker.ts`, `useRecorderEngine.ts`, `chunkStorage.ts` (referência OPFS reescrita para persistência progressiva + fallback IndexedDB/memória).
- Rejeitados explicitamente: Next.js, Express, `convertToMp4` server-side, analytics, branding, assets e lockfile upstream.
- Correções aplicadas na extração:
  - Contagem regressiva obrigatória de **5 segundos** somente após permissão de captura válida;
  - Bitrates legíveis para ERP (`3.5 Mbps` VP9 / `4 Mbps` VP8 / `128 kbps` áudio);
  - Persistência progressiva por bloco (`OPFS` → fallback `IndexedDB` → fallback memória) com telemetria e recuperação de rascunho;
  - Patch puro em TypeScript do elemento EBML `Duration` (`0x4489`) em WebM para habilitar barra de busca/duração sem FFmpeg/WASM;
  - Cleanup determinístico de todas as tracks (`screen`, `audio`, `mic`, `camera`), listeners `ended`, `AudioContext.close()`, `Worker.terminate()` e `URL.revokeObjectURL()`;
  - Efeitos `:hover` restritos a `@media (hover: hover) and (pointer: fine)` (sem hover em touch).
  - Tipografia Poppins 400/500/600/700 empacotada localmente via `@fontsource/poppins`.

## 2. Evidências automatizadas executadas (26/12/2026)

Ambiente: Node `v26.13.1`, pnpm `12.21.0`, Windows PowerShell.

| Comando | Exit code | Resultado observado |
|---|---:|---|
| `pnpm install` | `0` | Lockfile íntegro; `esbuild@0.25.12` liberado via `pnpm-workspace.yaml` |
| `pnpm audit --prod` | `0` | `No known vulnerabilities found` |
| `pnpm typecheck` | `0` | `tsc --noEmit` limpo (`strict: true`, `noUncheckedIndexedAccess: true`) |
| `pnpm lint` | `0` | `eslint src` limpo |
| `pnpm test` | `0` | **3 arquivos / 15 testes PASS** (`webmDuration.test.ts`: 4, `recorderEngine.test.ts`: 6, `driveApi.test.ts`: 5) |
| `pnpm build` | `0` | Build Vite OK (`dist/assets/backgroundRenderer.worker-*.js`, Poppins WOFF2 400–700 locais, JS `288.16 kB` / `88.73 kB` gzip, CSS `8.98 kB` / `2.55 kB` gzip) |

## 3. Validações manuais pendentes (requer desktop real + Google OAuth)

Antes de executar os testes do Google Drive:
1. Provisionar **Google OAuth Client ID (Web)** com origem autorizada `http://localhost:5173` e `http://127.0.0.1:5173`.
2. Copiar `.env.example` para `.env.local` (ignorado pelo Git) e preencher `VITE_GOOGLE_CLIENT_ID=<seu-client-id>`.
3. Iniciar `pnpm dev` e abrir `http://localhost:5173`.

| Cenário | Status |
|---|---|
| Permissão de tela/janela/aba + negação e recuperação sem travar | Pendente |
| Contagem regressiva real de 5 s após permissão + cancelamento liberando luz/tracks de câmera e mic | Pendente |
| Áudio real (microfone, áudio do sistema/aba quando suportado, ambos sem eco/duplicação) | Pendente |
| Webcam PiP circular + encerramento pelo botão nativo "Parar compartilhamento" do navegador | Pendente |
| Revisão local `<video>` com duração correta e barra de busca (seek) em WebM | Pendente |
| Gravação longa (10 min e 30 min) medindo RAM total, CPU, tamanho final e sincronização A/V | Pendente |
| Recuperação de rascunho OPFS/IndexedDB após reload | Pendente |
| OAuth GIS (`drive.file`, token em memória) em conta pessoal Google e Google Workspace | Pendente |
| Criação idempotente de `Meu Drive/Rekfy/`, `Sem trilha` e nova trilha via `appProperties` | Pendente |
| Upload resumable direto com barra de progresso, cancelamento e retomada (`308` + `Range`) preservando cópia local | Pendente |
| Publicação por arquivo (`anyone/reader/allowFileDiscovery=false`) + verificação em aba anônima + erro `403` em Workspace restrito | Pendente |
| Embed `iframe /preview` + atraso de processamento + fallback "Abrir no Google Drive" | Pendente |

## 4. Staging Cloudflare + Neon + SSO Satortenet (26/12/2026)

- **Neon PostgreSQL 18.7 (`sa-east-1`, dedicado):** `ep-tiny-surf-b62zzv8m-pooler.c-2.sa-east-1.aws.neon.tech` / database `neondb`.
  - Migrations aplicadas: `001_rekfy_foundation.sql`, `002_playlist_share_ref.sql` (`Pending: 0`, role `rekfy_app` com `bypassrls=false`).
  - Prova real RLS (`pnpm db:verify-rls`): **`6/6 PASS`** (executada em transação com `ROLLBACK` total).
- **SSO Satortenet (`7venbox@ddb9e45`):**
  - Migration `015_add_rekfy_product.sql` aplicada nos 3 bancos Neon (`staging`, `test`, `production`) com `6/6 PASS` RLS em cada.
  - `satortenet-account` publicado em `account.satortenet.com` (versão `b35cf3e6-8bdf-4741-9b79-909f0cfc6283`).
- **Cloudflare Hyperdrive:** `rekfy-neon-staging` (`cdf02f0b0f1b4013bd52b26d6d6d7e24`, `caching: disabled`).
- **Cloudflare Worker Staging:** `https://rekfy-staging.smkahrun01.workers.dev` (versão `1f72e0d2-462c-40f3-8f49-719b02f0d7c1`, Service Binding `ACCOUNT_SERVICE -> satortenet-account`).
- **Verificações locais MVP:** `pnpm audit --prod` (`0`), `pnpm typecheck` (`0`), `pnpm lint` (`0`), `pnpm test` (**4 arquivos / 23 testes PASS**), `pnpm build` (`0`).
- **Smoke test ao vivo:**
  - `GET /api/v1/health` → `200` (`ok: true`, `db: "connected"`, `rekfyAppRole: true`, `ssoBound: true`).
  - `GET /api/v1/auth/login?returnTo=/gravar` → `302` para `https://account.satortenet.com/entrar?client_id=rekfy&...`.
  - `GET /api/v1/auth/me` → `200` (`authenticated: false`, `ssoBound: true`).
  - `GET /api/v1/library` → `401`.
  - `GET /v/nonexistent-token-check` → `200` (`noindex, nofollow`, `private, no-store`).
- **Pendente do responsável:**
  1. Confirmar `https://rekfy-staging.smkahrun01.workers.dev` em **Origens JavaScript autorizadas** no Google Cloud Console (Client ID Web do projeto `satortenet`).
  2. Executar o fluxo completo ponta a ponta no staging: login Satortenet → gravar tela (5 s) → salvar em trilha no Drive → publicar → assistir em aba anônima (`/t/:token`) → salvar referência na biblioteca.
  3. Autorizar publicação de produção (`rekfy.satortenet.com`) quando os testes manuais forem aprovados.
