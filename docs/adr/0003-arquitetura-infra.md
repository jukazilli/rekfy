# ADR 003 — Arquitetura modular Cloudflare + Neon
Status: Produção publicada em `https://rekfy.satortenet.com` (26/12/2026); verificação de marca OAuth Google pendente do titular

## Contexto
A Rekfy integra o hub Satortenet com orçamento reduzido e captura local, sem duplicar autenticação. Os produtos em produção do ecossistema (`7venbox` e `MyFitPenPal`) consolidaram Cloudflare Hyperdrive + `pg` + `FORCE ROW LEVEL SECURITY` e SSO via `SATORTENET_APP_CONTRACT`.

## Decisão
Frontend React/TypeScript/Vite, motor independente da UI. GitHub `jukazilli/rekfy` é a fonte. Publicação ativa em **`rekfy.satortenet.com`** por Cloudflare Workers + Static Assets e Custom Domain; API de identidade, vídeos, trilhas, links, playlists e integração Drive em módulos. CDN apenas de assets/páginas públicas.

**Banco de dados (alinhado ao padrão Satortenet, substituindo `@neondatabase/serverless`):** Neon PostgreSQL somente para metadados (nunca binários), acessado pelo Worker via **Cloudflare Hyperdrive (`caching: disabled`) + `pg` (`node-postgres`) + `nodejs_compat`**, utilizando role restrita `rekfy_app` (`NOBYPASSRLS`) e **`FORCE ROW LEVEL SECURITY`** por `owner_user_id` (`app.current_user_id`).

**Recursos provisionados (26/12/2026 — sem segredos):**
- **Neon PostgreSQL 18.7 (projeto dedicado, `sa-east-1`):** `ep-tiny-surf-b62zzv8m-pooler.c-2.sa-east-1.aws.neon.tech` / database `neondb` (`001_rekfy_foundation.sql`, `002_playlist_share_ref.sql` e `003_security_hardening.sql` aplicadas, role `rekfy_app` `bypassrls=false`, prova RLS `8/8 PASS` com rollback total).
- **Cloudflare Hyperdrive:** `rekfy-neon-staging` (`id: cdf02f0b0f1b4013bd52b26d6d6d7e24`, `caching: disabled`).
- **Cloudflare Worker Produção:** `satortenet-rekfy` → **`https://rekfy.satortenet.com`** (Custom Domain, `workers_dev: false`, versão `890d21e6-c56b-4ef1-b66e-9564aa19efe3`, `observability.enabled` + `traces.enabled`).
- **Cloudflare Worker Staging:** `rekfy-staging` → `https://rekfy-staging.smkahrun01.workers.dev` (versão `743a5c1b-9fc2-45f2-80a6-1f65a6ec08f5`).
- **SSO Central Satortenet (`7venbox@ddb9e45`):** produto `'rekfy'` registrado em `PRODUCT_REGISTRY` (`showInHub: false` até verificação de marca Google), `SSO_ALLOWED_CLIENTS` e migration `015_add_rekfy_product.sql` aplicada nos 3 bancos Neon (`staging`, `test`, `production`) com `6/6 PASS` RLS cada; `satortenet-account` publicado em `account.satortenet.com` (versão `b35cf3e6-8bdf-4741-9b79-909f0cfc6283`).
- **Páginas públicas para OAuth Google:** `/`, `/privacidade`, `/termos`, `/rekfy-logo-120.png`, `/favicon.svg`, `/robots.txt` e `/sitemap.xml`.

**Autenticação central (`SATORTENET_APP_CONTRACT`):** SSO via `account.satortenet.com` usando **OIDC Authorization Code + PKCE (`S256`)**, **Service Binding (`ACCOUNT_SERVICE`)** para `satortenet-account` nas rotas internas `https://account.internal/api/v1/internal/sessions/{exchange,verify,revoke}`, e cookie host-only `__Host-satortenet_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`).

Separar ambientes de teste e produção; migrações versionadas, isolamento por usuário/produto, observabilidade sem conteúdo de gravações. Blog/landing publicamente renderizáveis/indexáveis.

## Alternativas
Next full-stack (avaliar só se benefício comprovado); Supabase separado (duplicação de infra); hospedagem/transcoding integral de vídeo (custo e responsabilidade).

## Consequências e validação
Não criar recursos, DNS nem banco antes da autorização e de conhecer a implementação de SSO em andamento. Confirmar limites, orçamento, conexão PostgreSQL, cookies/CORS/callbacks e política de sessão entre subdomínios; usar parâmetros e migrações idempotentes, sem segredos no Git. Escalar apenas quando medição justificar.
