# ADR 003 — Arquitetura modular Cloudflare + Neon
Status: Proposto | 26/12/2026

## Contexto
A Rekfy integra o hub Satortenet com orçamento reduzido e captura local, sem duplicar autenticação.

## Decisão
Frontend React/TypeScript/Vite, motor independente da UI. Publicação planejada em rekfy.satortenet.com na Cloudflare (assets estáticos/Workers ou equivalente validado); API de identidade, vídeos, links, playlists e integração Drive em módulos. Neon PostgreSQL para metadados, nunca binários de vídeo. Login via contrato do serviço central Satortenet; credenciais e tokens sensíveis tratados exclusivamente conforme desenho seguro da integração. Separar ambientes de teste e produção; migrações versionadas, isolamento por usuário/produto, observabilidade sem conteúdo de gravações. Blog/landing publicamente renderizáveis/indexáveis.

## Alternativas
Next full-stack (avaliar só se benefício comprovado); Supabase separado (duplicação de infra); hospedagem/transcoding integral de vídeo (custo e responsabilidade).

## Consequências e validação
Não criar recursos, DNS nem banco antes da autorização e de conhecer a implementação de SSO em andamento. Confirmar limites, orçamento, conexão PostgreSQL, cookies/CORS/callbacks e política de sessão entre subdomínios; usar parâmetros e migrações idempotentes, sem segredos no Git. Escalar apenas quando medição justificar.
