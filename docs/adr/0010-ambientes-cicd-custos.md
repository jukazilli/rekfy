# ADR 010 — Ambientes, CI/CD e limites
Status: Stack aprovada; configuração pendente | 26/12/2026

## Contexto
GitHub, Cloudflare e Neon já fazem parte da Satortenet. O responsável informa que o banco Rekfy está criado.

## Decisão
GitHub main como fonte de produção; branches de trabalho, checks, preview Cloudflare isolado, validação antes do merge/deploy, rollback por versão. Workers + Static Assets, Custom Domain rekfy.satortenet.com, TLS, secrets segregados; Neon separado por ambiente (branch/db existente confirmados), migrações versionadas, credencial de runtime com acesso mínimo e sem DDL; conexão serverless. Sem deploy automático em produção antes de configurar gates. Google OAuth de teste e produção com origens autorizadas e configuração de marca/privacidade; nenhum segredo no Git. Logs sem tokens, resource keys, links completos ou conteúdo de mídia. Cache público apenas para assets e conteúdo público; rotas de link/sessão com no-store e noindex.

## Alternativas
Criar nova infraestrutura duplicada; hospedar binários; publicar direto em produção. Rejeitadas.

## Consequências e validação
Consulta de 26/12: zona satortenet.com existe; subdomínio sem registro; projeto Neon satortenet na região aws-sa-east-1 com branches producao/staging/teste; banco Rekfy não localizado por nome na conexão consultada. Confirmar com o titular. Cloudflare Free 100 mil requisições Worker/dia, Neon Free franquia por projeto; estimativa incremental zero se houver folga, não garantia. Monitorar uso compartilhado; Workers Paid a partir de US$ 5/mês por conta (consultar preços vigentes no deployment). Não provisionar antes de autorização. Fontes: [Cloudflare Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [Pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Neon connection](https://neon.com/docs/connect/choose-connection), [Neon plans](https://neon.com/docs/introduction/plans), [Google verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification).
