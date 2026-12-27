# ADR 003 — Arquitetura modular Cloudflare + Neon
Status: Staging provisionado e validado em 26/12/2026; produção e habilitação SSO no `7venbox` aguardam autorização

## Contexto
A Rekfy integra o hub Satortenet com orçamento reduzido e captura local, sem duplicar autenticação. Os produtos em produção do ecossistema (`7venbox` e `MyFitPenPal`) consolidaram Cloudflare Hyperdrive + `pg` + `FORCE ROW LEVEL SECURITY` e SSO via `SATORTENET_APP_CONTRACT`.

## Decisão
Frontend React/TypeScript/Vite, motor independente da UI. GitHub `jukazilli/rekfy` é a fonte. Publicação planejada em `rekfy.satortenet.com` por Cloudflare Workers + Static Assets e Custom Domain; API de identidade, vídeos, trilhas, links, playlists e integração Drive em módulos. CDN apenas de assets/páginas públicas.

**Banco de dados (alinhado ao padrão Satortenet, substituindo `@neondatabase/serverless`):** Neon PostgreSQL somente para metadados (nunca binários), acessado pelo Worker via **Cloudflare Hyperdrive (`caching: disabled`) + `pg` (`node-postgres`) + `nodejs_compat`**, utilizando role restrita `rekfy_app` (`NOBYPASSRLS`) e **`FORCE ROW LEVEL SECURITY`** por `owner_user_id` (`app.current_user_id`).

**Recursos provisionados em staging (26/12/2026 — sem segredos):**
- **Neon PostgreSQL 18.7 (projeto dedicado, `sa-east-1`):** `ep-tiny-surf-b62zzv8m-pooler.c-2.sa-east-1.aws.neon.tech` / database `neondb` (`001_rekfy_foundation.sql` aplicada, role `rekfy_app` `bypassrls=false`, prova RLS `6/6 PASS` com rollback total).
- **Cloudflare Hyperdrive:** `rekfy-neon-staging` (`id: cdf02f0b0f1b4013bd52b26d6d6d7e24`, `caching: disabled`).
- **Cloudflare Worker Staging:** `rekfy-staging` → `https://rekfy-staging.smkahrun01.workers.dev` (versão `df479c1f-92c3-4d7c-8031-adcc66b6a6bb`, `observability.enabled` + `traces.enabled`).
- **Produção (`env.production` / `rekfy.satortenet.com`):** configurada no `wrangler.jsonc`, **não publicada**.

**Autenticação central (`SATORTENET_APP_CONTRACT`):** SSO via `account.satortenet.com` usando **OIDC Authorization Code + PKCE (`S256`)**, **Service Binding (`ACCOUNT_SERVICE`)** para `satortenet-account` nas rotas internas `https://account.internal/api/v1/internal/sessions/{exchange,verify,revoke}`, e cookie host-only `__Host-satortenet_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`). A habilitação de `rekfy` no `SSO_ALLOWED_CLIENTS` e constraints do `7venbox` aguarda autorização explícita.

Separar ambientes de teste e produção; migrações versionadas, isolamento por usuário/produto, observabilidade sem conteúdo de gravações. Blog/landing publicamente renderizáveis/indexáveis.

## Alternativas
Next full-stack (avaliar só se benefício comprovado); Supabase separado (duplicação de infra); hospedagem/transcoding integral de vídeo (custo e responsabilidade).

## Consequências e validação
Não criar recursos, DNS nem banco antes da autorização e de conhecer a implementação de SSO em andamento. Confirmar limites, orçamento, conexão PostgreSQL, cookies/CORS/callbacks e política de sessão entre subdomínios; usar parâmetros e migrações idempotentes, sem segredos no Git. Escalar apenas quando medição justificar.
