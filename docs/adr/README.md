# Architecture Decision Records — Rekfy

Data base: 26/12/2026. Todos os registros abaixo têm status **Proposto**, aguardando validação técnica e autorização de execução. Decisões de escopo já alinhadas com o responsável são premissas; nenhuma ADR afirma que o software ou a infraestrutura foi implantado.

| ADR | Decisão | Gate |
|---|---|---|
| [001](0001-reuso-open-source.md) | Reutilização de código e licenças | PoC e auditoria |
| [002](0002-captura-web-local.md) | Captura web local e estados | Testes reais |
| [003](0003-arquitetura-infra.md) | Arquitetura Cloudflare e Neon | Validar recursos/SSO |
| [004](0004-google-drive.md) | Drive como armazenamento do proprietário | OAuth, upload e playback |
| [005](0005-identidade-biblioteca.md) | Identidade, biblioteca e playlists | Contrato de autenticação |
| [006](0006-links-e-privacidade.md) | Links próprios e permissões | Testes de acesso/revogação |
| [007](0007-ux-aquisicao.md) | UX, páginas públicas e monetização | Protótipo e discovery comercial |
| [008](0008-qualidade-e-entrega.md) | Qualidade, testes e rollout | Critérios de aceite |

Ao alterar uma decisão, registrar nova ADR ou marcar a anterior como substituída. Fixar a revisão dos projetos de terceiros após a PoC, antes da importação.
