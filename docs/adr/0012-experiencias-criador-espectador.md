# ADR 012 — Experiências distintas para criar e assistir
Status: Aprovado pelo responsável em 26/12/2026 (protótipo v01 aceito como baseline Gate 2)

## Contexto
Um analista precisa gravar/publicar rapidamente; um cliente precisa consumir um treinamento sem distrações. Mesma pessoa pode fazer ambos, não são papéis rígidos de cadastro.

## Decisão
Criador: landing com ação Gravar, controle focado, revisão e salvar em trilha; workspace Meus vídeos/Minhas trilhas com master-detail, ordem das aulas, ações contextuais e publicação. Espectador: link direto sem login obrigatório; player panorâmico à esquerda e lista de aulas à direita, título e contexto; modo expandido que prioriza vídeo; mobile visualizador acima e lista abaixo; opção discreta de salvar trilha/playlist via conta Satortenet.

Refinamentos aprovados no fechamento do Gate 2 (26/12/2026):
- Botões de ação podem combinar ícone Lucide + rótulo textual curto para clareza imediata no domínio de gravação/compartilhamento.
- Lista lateral de aulas limpa (índice numérico + título + duração), sem thumbnails de conteúdo persistidas no backend (aderente à ADR 009).
- Controles externos do player restritos a Anterior / Próxima aula / Modo teatro / Abrir no Drive / Salvar — sem barra de progresso falsa sobre o `iframe /preview` do Google Drive (aderente à ADR 006).
- Efeitos `:hover` restritos a `@media (hover: hover) and (pointer: fine)` (sem hover em superfícies touch/mobile).
- Tipografia Poppins empacotada localmente no build.

Padrão familiar de playlist de vídeo (YouTube), organização Drive e compartilhamento de Loom/Cap; layout, marca e componentes originais. Evitar copiar interface proprietária pixel a pixel. Sem ads durante trabalho e consumo. Ver [UX-FLOWS.md](../UX-FLOWS.md).

## Alternativas
Dashboard único para ambas as tarefas; tela cheia obrigatória; exigir login do espectador; cópia da UI do YouTube. Rejeitadas.

## Consequências e validação
Aplicar heurísticas Nielsen (status, consistência, controle, prevenção de erros, reconhecimento, baixa densidade), acessibilidade WCAG 2.2 AA como meta, estados responsivos e testes por tarefa. Prototipar fluxos navegáveis de criador e espectador em desktop/mobile antes do código do produto. Controles de player dependem das APIs permitidas pelo embed: não fingir play/autoplay, progresso ou tracking se indisponível. Fontes: [NN/g 10 heurísticas](https://www.nngroup.com/articles/ten-usability-heuristics/), [W3C tamanho alvo](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum), [W3C focus visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible).
