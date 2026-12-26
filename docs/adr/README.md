# Architecture Decision Records — Rekfy

Data base: 26/12/2026. Infraestrutura, custódia, base open source (ADR 001), alinhamento de runtime Postgres/SSO (ADR 003) e aceite do protótipo v01 (ADR 012) aprovados pelo responsável em 26/12/2026. Nenhuma ADR autoriza provisionamento de produção ou deploy sem gate específico.

| ADR | Decisão | Gate |
|---|---|---|
| [001](0001-reuso-open-source.md) | Reutilização seletiva: ScreenREC MIT + Vite próprio | Aprovado em 26/12/2026; Etapa 1 (motor real + Drive) em execução na branch `feat/gate1-recorder-drive-poc` |
| [002](0002-captura-web-local.md) | Captura web local e estados | Motor real em validação (Etapa 1) |
| [003](0003-arquitetura-infra.md) | Arquitetura Cloudflare Hyperdrive + `pg` + RLS + SSO Satortenet | Padrão alinhado em 26/12/2026; identificação do banco Neon Rekfy pendente |
| [004](0004-google-drive.md) | Drive como armazenamento do proprietário | Harness OAuth/upload/playback em validação (Etapa 1) |
| [005](0005-identidade-biblioteca.md) | Identidade, biblioteca e playlists | Contrato `SATORTENET_APP_CONTRACT` mapeado |
| [006](0006-links-e-privacidade.md) | Links próprios e permissões | Testes de acesso/revogação |
| [007](0007-ux-aquisicao.md) | UX, páginas públicas e monetização | Gate 2 aprovado; Gate 4 após MVP |
| [008](0008-qualidade-e-entrega.md) | Qualidade, testes e rollout | Critérios de aceite |
| [009](0009-custodia-video.md) | Custódia e responsabilidades por arquivos | PoC integrada |
| [010](0010-ambientes-cicd-custos.md) | Ambientes, CI/CD e custos | Identificar recurso Neon existente |
| [011](0011-trilhas-pastas-drive.md) | Trilhas físicas e organização no Drive | CRUD e reconciliação |
| [012](0012-experiencias-criador-espectador.md) | Separar criador e espectador; player de trilha | Protótipo v01 aprovado em 26/12/2026 |

Ao alterar uma decisão, registrar nova ADR ou marcar a anterior como substituída. Fixar a revisão dos projetos de terceiros após a PoC, antes da importação.
