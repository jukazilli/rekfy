# ADR 003 — Arquitetura modular Cloudflare + Neon
Status: Decisão de stack aprovada e alinhada ao padrão Satortenet em 26/12/2026; identificação Neon pendente

## Contexto
A Rekfy integra o hub Satortenet com orçamento reduzido e captura local, sem duplicar autenticação. Os produtos em produção do ecossistema (`7venbox` e `MyFitPenPal`) consolidaram Cloudflare Hyperdrive + `pg` + `FORCE ROW LEVEL SECURITY` e SSO via `SATORTENET_APP_CONTRACT`.

## Decisão
Frontend React/TypeScript/Vite, motor independente da UI. GitHub `jukazilli/rekfy` é a fonte. Publicação planejada em `rekfy.satortenet.com` por Cloudflare Workers + Static Assets e Custom Domain; API de identidade, vídeos, trilhas, links, playlists e integração Drive em módulos. CDN apenas de assets/páginas públicas.

**Banco de dados (alinhado ao padrão Satortenet, substituindo `@neondatabase/serverless`):** Neon PostgreSQL somente para metadados (nunca binários), acessado pelo Worker via **Cloudflare Hyperdrive (`caching: disabled`) + `pg` (`node-postgres`) + `nodejs_compat`**, utilizando role restrita `rekfy_app` (`NOBYPASSRLS`) e **`FORCE ROW LEVEL SECURITY`** por `user_id` (`app.current_user_id`). Identificação do projeto/branch/database Neon existente da Rekfy permanece pendente de inspeção no Neon Console; não duplicar recursos.

**Autenticação central (`SATORTENET_APP_CONTRACT`):** SSO via `account.satortenet.com` usando **OIDC Authorization Code + PKCE (`S256`)**, **Service Binding (`ACCOUNT_SERVICE`)** para `satortenet-account` nas rotas internas `https://account.internal/api/v1/internal/sessions/{exchange,verify,revoke}`, e cookie host-only `__Host-satortenet_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`). A habilitação de `rekfy` no `SSO_ALLOWED_CLIENTS` e constraints do `7venbox` ocorrerá somente na Etapa 2 após autorização explícita.

Separar ambientes de teste e produção; migrações versionadas, isolamento por usuário/produto, observabilidade sem conteúdo de gravações. Blog/landing publicamente renderizáveis/indexáveis.

## Alternativas
Next full-stack (avaliar só se benefício comprovado); Supabase separado (duplicação de infra); hospedagem/transcoding integral de vídeo (custo e responsabilidade).

## Consequências e validação
Não criar recursos, DNS nem banco antes da autorização e de conhecer a implementação de SSO em andamento. Confirmar limites, orçamento, conexão PostgreSQL, cookies/CORS/callbacks e política de sessão entre subdomínios; usar parâmetros e migrações idempotentes, sem segredos no Git. Escalar apenas quando medição justificar.
