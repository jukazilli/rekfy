# Plano de execução — aguardando autorização

## Gate 0 — Documentação (concluída quando publicada no Git)
Discovery v1.1 consolidado, decisões de infraestrutura/custódia aprovadas e detalhes de trilhas/UX registrados. **Não autoriza execução.** Sem código importado, sem infra, sem deploy.

## Gate 1 — PoC técnica (autorizada e executada parcialmente)
**Resultado 26/12/2026:** [relatório e evidências](poc/RECORDER-POC.md). A comparação do motor passou nos cenários sintéticos de 3 s e 60 s, mixagem, webcam e pausa/retomada. Captura real, 10/30 min, recuperação, compatibilidade e integração OAuth/Drive/player ainda pendentes. Não considerar o gate integralmente concluído. Proposta de arquitetura: núcleo ScreenREC seletivo + Vite próprio; revisão pelo responsável antes de importar para o produto.
1. Recuperar Contrast e ScreenREC em workspaces isolados, registrar URL, SHA, licença, versão de runtime e lockfile. Snapshots recuperados por API após falha TLS de clone; arquivos obtidos conferidos pelo hash, assets não essenciais omitidos. Build/testes realizados com adaptações locais documentadas. Auditoria de dependências ainda não concluída.
2. Exercitar ambos com a mesma matriz de testes e registrar evidências, navegador/OS, formato, duração, memória, tamanho e erro observado. Escolher base somente após comparação objetiva. Testes manuais com dados fictícios, nunca telas de clientes.
3. Validar Drive separadamente (conta pessoal e Workspace de teste autorizadas, sem credenciais no Git ou criação de recursos de produção): OAuth temporário, pasta raiz/trilha, upload direto retomável, publicação por arquivo e player com fallback. O teste prévio informado pelo responsável confirma viabilidade inicial, não substitui teste integrado. Se não houver condições de testar OAuth/playback, registrar bloqueio, não simular sucesso.
4. Atualizar ADRs e submeter a escolha e limitações ao responsável.

| Teste | Critério mínimo |
|---|---|
| Captura | Selecionar aba/janela/tela, negar/cancelar e recuperar sem travar. |
| Countdown | 5 s depois da permissão; cancelamento não deixa câmera/mic ativos. |
| Controle | Pausar, retomar, parar pelo navegador ou app, revisar/baixar arquivo válido. |
| Áudio | Mic, áudio compartilhado quando disponível, ambos; volume inteligível e sem duplicação. |
| Webcam | Opcional e composição correta; lidar com desconexão/negação. |
| Qualidade | Texto de ERP legível, vídeo reproduzível, sincronização A/V. Medir em 1/10/30 min como cenários propostos, sem promessa de duração ilimitada. |
| Resiliência | Falha de codec, ausência de dispositivo, refresh/fechamento, quota; aviso e recuperação quando tecnicamente possível. |
| Drive | Retomar upload, falha de rede/quota/consentimento, não perder cópia local. |
| Link | Playback em visitante sem conta quando autorizado, restrição corporativa, revogação, arquivo apagado e fallback claro. |
| Trilhas | Criar/renomear pasta, mover arquivo, ordenar sem renomear, retry sem duplicação, reconciliar mudança manual, arquivar sem apagar vídeos. |
| Publicação | Link de trilha contém apenas vídeos publicados; nenhum compartilhamento involuntário de pasta; bloqueio parcial tratado; novas inclusões privadas até confirmação. |
| Player | Lista lateral e player grande no desktop; lista abaixo no mobile; seleção de vídeo e navegação por teclado; não prometer detecção de progresso/autoplay sem API do embed. |

## Gate 2 — Protótipo navegável e validação de UX (v01 entregue; aguardando aceite)
Landing editorial, configuração, countdown, gravação, revisão, biblioteca, trilhas do criador, playlists pessoais, compartilhamento e player de vídeo/trilha. Seguir [especificação de UX](UX-FLOWS.md) e apresentar protótipo clicável com estados felizes/tristes, desktop e mobile. Estados de permissão, vazio, erro e confirmação de exclusão. [Protótipo v01 e roteiro de aceite](design/prototypes/rekfy/v01/README.md) entregues; teste de interação em Chromium e revisão visual desktop/mobile realizados. Sem integração real. Aguardar aprovação do responsável; lacunas do Gate 1 permanecem abertas.

## Gate 3 — Implementação incremental
- Importar módulos selecionados com licença e manifesto de origem (THIRD_PARTY_NOTICES.md); UI própria; monitorar memória/codec.
- Testar CRUD, sincronização e autorização: sessão, vídeo, trilhas/pastas, playlists, aliases e compartilhamentos. Integração com SSO Satortenet sem duplicar contas. Identificar o banco Rekfy existente antes de provisionar ou migrar; Cloudflare Worker e domínio só após autorização. Configurar CI, preview e segredos separados antes da produção.
- Google Drive: upload direto navegador→Google; nenhum binário nos servidores da Rekfy, nem proxy ou transcode. Player somente com condições validadas; segredos fora do Git, tratamento de token, retry, estados, revogação.
- Publicação de preview, teste de regressão, teste manual do responsável, domínio de produção e rollback documentado.

## Gate 4 — Comercial
Validar demanda via ferramentas de palavras-chave, concorrentes e oportunidades; conteúdo útil focado em suporte/TI. Verificar políticas e elegibilidade AdSense; não montar anúncios no player/gravador. Publicar landing/blog somente com comunicação compatível com funcionalidades comprovadas.

## Definição de pronto do MVP
Fluxo de gravação/download testado no desktop alvo; dados/privacidade protegidos; CRUD e compartilhamento validados; testes e limitações documentados; custos e infraestrutura aprovados; UX revisada pelo responsável. Funcionalidades do Drive/player bloqueadas ou limitadas não podem ser vendidas como prontas.
