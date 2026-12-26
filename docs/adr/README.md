# Architecture Decision Records — Rekfy

Data base: 26/12/2026. Infraestrutura e custódia aprovadas em 26/12/2026; detalhes de trilhas e UX incorporados por solicitação do responsável. Status distingue decisão de produto aprovada e implementação pendente de PoC/protótipo. Nenhuma ADR autoriza execução nem afirma que a infra foi implantada.

| ADR | Decisão | Gate |
|---|---|---|
| [001](0001-reuso-open-source.md) | Reutilização seletiva: recomendação ScreenREC + Vite próprio | [PoC parcial](../poc/RECORDER-POC.md); aprovação e auditoria pendentes |
| [002](0002-captura-web-local.md) | Captura web local e estados | Testes reais |
| [003](0003-arquitetura-infra.md) | Arquitetura Cloudflare e Neon | Validar recursos/SSO |
| [004](0004-google-drive.md) | Drive como armazenamento do proprietário | OAuth, upload e playback |
| [005](0005-identidade-biblioteca.md) | Identidade, biblioteca e playlists | Contrato de autenticação |
| [006](0006-links-e-privacidade.md) | Links próprios e permissões | Testes de acesso/revogação |
| [007](0007-ux-aquisicao.md) | UX, páginas públicas e monetização | Protótipo e discovery comercial |
| [008](0008-qualidade-e-entrega.md) | Qualidade, testes e rollout | Critérios de aceite |
| [009](0009-custodia-video.md) | Custódia e responsabilidades por arquivos | PoC integrada |
| [010](0010-ambientes-cicd-custos.md) | Ambientes, CI/CD e custos | Identificar recurso existente |
| [011](0011-trilhas-pastas-drive.md) | Trilhas físicas e organização no Drive | CRUD e reconciliação |
| [012](0012-experiencias-criador-espectador.md) | Separar criador e espectador; player de trilha | [Protótipo v01 entregue](../design/prototypes/rekfy/v01/README.md); aceite pendente |

Ao alterar uma decisão, registrar nova ADR ou marcar a anterior como substituída. Fixar a revisão dos projetos de terceiros após a PoC, antes da importação.
