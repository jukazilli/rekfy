# Rekfy — passagem de contexto para Gemini
Data: 26/12/2026. Responsável: Juliano Zilli.
Repositório: https://github.com/jukazilli/rekfy.git
Baseline de UX: commit 6b31eebee0c6e27a1cc5ec09a5c307583f723f37 (main). Este documento não é aprovação de implementação ou deploy.

## 1. Produto e objetivo
Rekfy é uma ferramenta web única do hub Satortenet para analistas de suporte, implantação, TI e treinamento de clientes. Gravar rapidamente uma explicação, revisar e baixar localmente ou salvar no Google Drive do proprietário, gerar link curto Rekfy e enviar ao cliente uma aula ou trilha organizada. Sem instalação; sem cadastro para gravar, baixar e assistir a links autorizados. Conta Satortenet para organização persistente. Monetização futura por AdSense em landing/blog voltados a TI e suporte, sem anúncios no fluxo de gravação ou de reprodução. Não desenvolver outras ferramentas nesta fase.

## 2. O que ler em ordem
1. [README](../README.md)
2. [Discovery](DISCOVERY.md), [execução e gates](EXECUTION.md)
3. [ADRs 001–012](adr/README.md) (status distingue decisão, proposta e implementação)
4. [PoC e resultados](poc/RECORDER-POC.md), [evidência JSON](poc/results.json)
5. [Fluxos UX](UX-FLOWS.md)
6. [Protótipo navegável v01](design/prototypes/rekfy/v01/prototype.html) e seu [roteiro](design/prototypes/rekfy/v01/README.md). Abrir localmente e navegar; não confundir simulação com aplicação funcional.

## 3. Estado real e aprovação
| Gate | Estado | Pendência |
|---|---|---|
| 0 Discovery/ADRs | Documentado e aprovado | Atualizar apenas com decisões justificadas |
| 1 PoC | Parcial; sintético/Chromium headless | Aprovar motor, auditar dependências, captura real, 10/30 min, A/V, codecs, memória, recuperação, Drive/iframe |
| 2 UX | V01 entregue, smoke test executado | Aceite de Juliano e refinamentos |
| 3 App | Não iniciado | Autorização explícita e gates anteriores conforme risco |
| 4 Comercial | Não iniciado | Produto validado, conteúdo útil, demanda e elegibilidade AdSense |

O repo contém documentação, resultados e protótipo, não app de produção, schema implantado ou integração real. Os snapshots upstream e logs/mídias brutas permaneceram no ambiente scratch anterior, não presumir que serão acessíveis. O smoke test portátil do protótipo está ao lado do HTML. Não apresentar simulações como testes reais.

## 4. Reutilização seletiva do motor
Recomendação (a confirmar): módulos ScreenREC MIT, fixados em f811128318f76f790695444880d1420d3b0aba69 (https://github.com/heysagnik/screenREC); Contrast MIT 4cb8e882618cfe65d3aea5e9717982ca3ae16e69 (https://github.com/contrastio/recorder) referência/fallback. Ler o relatório antes de importar. Snapshots anteriores foram obtidos por API após falha TLS, sem desativar verificação. Não copiar UI, branding, assets, dependências integrais, Next/Express ou conversor server-side. Auditoria ScreenREC completa apontou vulnerabilidades inclusive high/critical; Contrast inconclusiva. Auditar a seleção mínima, resolver bloqueios e registrar licenças, SHA e THIRD_PARTY_NOTICES antes de importação.

Separar engine de captura, UI e persistência; adaptar lifecycle, countdown de 5 s somente após permissão, cancelamento, source ended, pause/retoma, finalização idempotente por evento e cleanup de todos os tracks, AudioContext/workers. Chunking progressivo e armazenamento local quando possível, recuperação e quota, preservar gravação até confirmação do upload/download, MIME suportado, WebM duração/seek, bitrates/legibilidade ERP. Não prometer gravação ilimitada, MP4 universal, captura móvel ou segurança sem testes.

## 5. Infra e integrações (sem alterar antes do plano aprovado)
- GitHub main é referência; trabalhar em branches pequenas, checks e PRs; revisar e versionar docs e evidências. Não sobrescrever alterações de outros agentes.
- Cloudflare Workers + Static Assets, domínio planejado rekfy.satortenet.com, zona satortenet.com já observada; subdomínio ainda não configurado na consulta anterior. Confirmar configuração atual, ambientes, custos e rollback. Não tocar em domínio/produção até autorização.
- Neon/PostgreSQL, metadados somente; titular informou banco Rekfy já criado, mas nome/ID não confirmado na conexão anterior. Projeto Satortenet/branches producao, staging e teste observados anteriormente. Identificar banco, branch e isolamento corretos antes de qualquer migration; não duplicar recursos. @neondatabase/serverless é proposta inicial de runtime. Nunca armazenar vídeo no DB.
- SSO Satortenet: outra frente em andamento. Descobrir o contrato de autenticação central e reaproveitar (identificador externo, sessão, callbacks, cookie/CORS, autorização), sem criar login independente ou alterar outro aplicativo por suposição. Separar autorização Drive do login; verificar configuração real antes de escolher desenho.
- Google Drive: consentimento mínimo drive.file, conta pessoal e Workspace de teste autorizadas. Padrão proposto temporário em memória, sem token persistido; validar requisitos de OAuth/GIS, upload direto navegador → Google, resumable, progresso/cancelamento/retry, confirmar upload antes de descartar cópia. Nenhum vídeo hospedado, retransmitido ou transcodificado na Rekfy (sem R2, proxy ou conversor backend). Nunca enviar segredo/URI de upload/tokens ao Git/logs.
- Estrutura Meu Drive: Rekfy / Nome da trilha / arquivo de vídeo; Rekfy / Sem trilha / arquivo avulso. Criação/renomeação/movimentação via UI + API, IDs estáveis e appProperties/idempotência; não inferir por nome nem duplicar em retry. Ordem de aula no Neon. Reconciliação de alteração externa por ID, sem varrer Drive nem recriar pasta sem confirmação. Playlist pessoal = referências, sem pasta ou arquivo novo. Escopo limitado a Meu Drive, subpastas de um nível; Shared Drives e adoção de arquivos externos não presumidos.
- Link curto opaco por vídeo ou trilha, autorização server-side e metadados mínimos, no-store/noindex; publicação por vídeo selecionado, padrão leitor/qualquer pessoa com link/sem descoberta se permitido, nunca pasta inteira. Novos vídeos ficam privados até publicação confirmada; separar publicação individual e inclusão na trilha. Revogar link Rekfy não revoga automaticamente link/permissão Drive; permissões do dono e políticas Workspace prevalecem. Mostrar falha parcial e fallback Drive/solicitar acesso. Não prometer autoplay/tracking/seek customizado se embed não permite.
- Excluir referência não exclui arquivo; arquivar/despublicar trilha sem apagar conteúdo; mover para Sem trilha com confirmação. Lixeira de arquivo Drive e exclusão de pasta vazia são operações distintas e explícitas. Ver ADRs 005/006/011.

## 6. UX e critérios de produto
Poppins, estilo editorial limpo, baixa densidade, vermelho coral #D9433D, azul profundo #182638, gelo #F6F7F9, branco. Paleta proposta, não aprovação final. Criador: site público > setup fonte tela/janela/aba, mic, câmera, áudio quando suportado > seleção nativa > countdown 5 s > gravação/pausa/parada > revisão > download ou salvar e compartilhar. Workspace: Meus vídeos, Minhas trilhas, Minha biblioteca, Configurações, ações contextuais e CRUD coerente. Espectador: player amplo à esquerda, aulas ordenadas à direita, mobile com lista abaixo, modo teatro, login somente para salvar referências. Inspirar-se nos padrões de interação existentes, sem copiar UI/branding de terceiros. Estados felizes, vazios, carregando, permissão negada, quota, upload interrompido, recurso removido, restrito, link desativado, confirmação/desfazer quando possível. Acessibilidade WCAG 2.2 AA como meta, responsividade e navegação por teclado. Sem anúncios no gravador/player.

## 7. Trabalho recomendado ao assumir
1. Ler documentação e inspecionar estado atual da main e branches; verificar o contexto existente do Gemini (SSO, Cloudflare/Neon e projetos Satortenet). Não resetar nem substituir trabalho em andamento.
2. Apresentar a Juliano uma síntese (confirmado/pendente/bloqueios), demonstrar protótipo local e pedir aceite de UX e recomendação do motor. Mostrar proposta de primeira etapa pequena, dependências, arquivos, riscos, custo, testes e critério de conclusão. **Aguardar autorização antes de código do produto, instalação de dependências com efeitos externos, migrations, OAuth, DNS ou deploy;** leitura e diagnóstico não destrutivo são permitidos.
3. Após autorização específica: completar PoC real/segurança em ambiente isolado usando dados fictícios; confirmar integração Drive pessoal/Workspace, iframe/fallback e contrato SSO. Registrar tudo e solicitar decisão para cada bloqueio.
4. Implementação incremental proposta: gravação local funcional → persistência/recuperação → SSO e metadados → OAuth/Drive → trilhas/links/player/biblioteca → segurança/qualidade/preview → validação titular → produção. Não liberar integração simulada como real. Cada incremento deve ter testes, evidência e docs atualizados no Git.
5. Comercial só depois de produto funcional validado: discovery de palavras-chave e conteúdo útil de suporte/TI, landing/blog editorial e AdSense conforme políticas vigentes. Não prometer funcionalidades/dados ainda não comprovados.
6. Reportar commit/branch, arquivos, testes realmente executados, limites, próxima decisão; não inventar credenciais, dados, resultados, URLs ativos ou aprovação.

## 8. Bloqueios que requerem decisão/dados do titular
- Aceite do protótipo e escolha da base ScreenREC seletiva após os achados.
- Acesso verificado ao banco Neon existente e identificação do contrato SSO Satortenet em desenvolvimento.
- Credenciais/configuração OAuth em ambiente de teste, contas Google pessoal/Workspace autorizadas e origem válida; não solicitar segredos em chat ou publicar em repo.
- Ambiente desktop real e autorização para validar e, mais tarde, publicar preview/produção. Medir limitações e custos; não provisionar duplicado.
