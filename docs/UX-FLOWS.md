# Rekfy — Especificação de UX v1.1

Direção inicial aprovada no discovery; protótipo visual navegável a validar antes da implementação. Usar padrões familiares, não copiar branding ou UI proprietária. Poppins, identidade própria Satortenet, baixa densidade, hierarquia tipográfica e espaçamento consistente. Não definir paleta final sem aprovação do protótipo.

## Arquitetura da informação

| Contexto | Superfície | Ação primária |
|---|---|---|
| Público | Landing, blog, guia, privacidade | Gravar tela |
| Criador | Gravador | Iniciar gravação |
| Criador | Revisão | Salvar em trilha / baixar |
| Criador | Meus vídeos | Consultar e organizar |
| Criador | Minhas trilhas | Criar trilha |
| Criador | Detalhe da trilha | Adicionar vídeo / compartilhar |
| Espectador | /v/:token | Assistir ao vídeo |
| Espectador | /t/:token | Assistir à trilha |
| Conta | Minha biblioteca / playlists | Retomar item salvo / organizar |
| Conta | Configurações | Conectar/desconectar Drive e gerenciar conta |

Não há cadastro de papel obrigatório; contextos mudam conforme tarefa. Link de espectador não abre dashboard de gerenciamento. Acesso sem conta a gravação/download e reprodução autorizada, login apenas para persistência e organização. Voltar após login mantém contexto.

## 1. Criador — fluxo de gravação e revisão

1. Landing: CTA Gravar tela; ajuste microfone/áudio disponível, webcam opcional e escolha de fonte nativa. Não exigir Drive nem login antecipadamente.
2. Permissões e countdown 5 segundos após selecionar fonte; cancelamento claro. Durante captura: timer, pausa/retomar e finalizar, controles concisos; evitar capturar acidentalmente telas confidenciais.
3. Revisão: preview funcional local, título e duração; Baixar disponível sem conta; Salvar no Drive (login Satortenet + consentimento Google sob demanda). Campo Trilha: selecionável, opção "+ Nova trilha" no mesmo contexto e Sem trilha; voltar preserva vídeo e dados.
4. Upload: barra de progresso, manter arquivo local, retry/cancelamento, não gerar sucesso falso. Após confirmação do Drive e registro no Neon, mostrar Abrir no Drive, Compartilhar e Voltar à trilha.

## 2. Criador — gerenciamento de trilhas
Layout workspace desktop: navegação lateral Gravar / Meus vídeos / Minhas trilhas / Minha biblioteca / Configurações. Home do criador com CTA Gravar e atalhos às últimas trilhas; não duplicar CTAs. Minhas trilhas em lista ou cards com título, número de vídeos e status de publicação. CTA Nova trilha abre formulário curto de nome, cria pasta Google vinculada e mostra confirmação ou erro. Detalhe usa master-detail: título, abrir pasta Drive, compartilhar, lista ordenável de vídeos com duração/status e ações contextuais. Ações por vídeo: assistir, renomear, mover trilha, compartilhar, remover/despublicar; apagar no Drive separado. Ações da trilha: renomear, publicar, arquivar/despublicar, mover vídeos, excluir pasta vazia mediante confirmação. Reordenar por drag-and-drop com alternativa acessível mover acima/abaixo. Se pasta renomeada ou removida no Drive, mostrar divergência em vez de recriar sem confirmação.

```text
┌──────────────────────────────────────────────────────────────┐
│ rekfy.     Minhas trilhas / Implantação ERP     [Compartilhar]│
├──────────────┬───────────────────────────────────────────────┤
│ Gravar       │ Implantação ERP          [Abrir no Google Drive]│
│ Meus vídeos  │ 3 vídeos                                      │
│ Minhas trilhas│ 1. Acesso inicial      04:32         [⋯]      │
│ Biblioteca   │ 2. Cadastro de clientes 06:10         [⋯]      │
│ Config.      │ 3. Emissão fiscal       08:45         [⋯]      │
│              │ [+ Adicionar vídeo]                           │
└──────────────┴───────────────────────────────────────────────┘
```

## 3. Espectador — assistir a um vídeo ou trilha
Padrão master-detail familiar de reprodução de playlist: player grande à esquerda (aprox. 70% do conteúdo em desktop largo), lista de aulas à direita (aprox. 30%, com largura mínima legível). Área do vídeo 16:9 preferencial, sem cortar texto ou forçar aspect para conteúdo diferente. Cabeçalho discreto de marca; título do vídeo e trilha, navegação anterior/próximo (ação troca seleção), opção ampliar/recolher a lista. A aula atual tem destaque visível, ordem, título e duração conhecida. Não inventar avaliações, comentários, inscritos, feed ou métricas. Sem exigir login para assistir. Salvar trilha ou vídeo na biblioteca é ação secundária; visitante que entra volta ao mesmo item. Em link restrito, mostrar Abrir no Google Drive/Solicitar acesso quando aplicável, sempre disponível como fallback, sem deduzir estado do frame por acesso cross-origin.

```text
┌──────────────────────────────────────────────────────────────┐
│ rekfy.                                       [Salvar trilha] │
├──────────────────────────────────────────────────────────────┤
│ Implantação ERP                                  3 vídeos    │
├───────────────────────────────────────────┬──────────────────┤
│                                           │ Nesta trilha     │
│                VISUALIZADOR               │ ▶ Acesso inicial│
│                  DO DRIVE                 │   04:32          │
│                                           │ 2 Cadastro       │
│                                           │   06:10          │
│                                           │ 3 Emissão fiscal │
│                                           │   08:45          │
├───────────────────────────────────────────┤                  │
│ Acesso inicial                            │                  │
│ [Abrir no Drive]           [Próximo]      │                  │
└───────────────────────────────────────────┴──────────────────┘
```

Mobile: player no topo em largura disponível, contexto e ações abaixo, lista de aulas em sequência vertical; evitar duas colunas estreitas ou scroll horizontal. Modo expandido e tela cheia dependem do visualizador/browser. Não desenhar controles falsos sobre iframe; usar controles do Google e navegação externa própria. Sem autoplay/retomada de segundo exato, conclusão automática ou telemetria de reprodução se o embed não permitir. Pode salvar última aula selecionada na conta como conveniência, não progresso verificado.

## 4. Compartilhamento e biblioteca
Ao publicar um vídeo/trilha, apresentar acesso geral: Qualquer pessoa com o link (pré-selecionado na ação, só leitor, confirmação explícita) ou Restrito. Mostrar lista selecionada de vídeos para trilha e status efetivo se alguma permissão falhar; nunca liberar pasta toda. Copiar link, desativar link Rekfy, abrir no Drive para gerenciar acesso real. Separar link de trilha dos links individuais. Biblioteca espectador: trilhas recebidas e playlists pessoais com referência; editar nome pessoal, remover, reordenar. Não replicar arquivos ou renomear original. Não mostrar título/metadados privados a visitantes de links revogados; para itens restritos, minimizar informação pública e indicar necessidade de acesso.

## 5. Padrões de interação e validação
- Familiaridade: fluxos de gravação Contrast/ScreenREC; padrão funcional de player + playlist lateral visto em YouTube; organização em pastas e compartilhamento do Drive; compartilhamento assíncrono de Loom/Cap. Referências de comportamentos, não clone de interface.
- Heurísticas de Nielsen: visibilidade de estado (gravando/upload/erro), linguagem comum, controle e desfazer, consistência, prevenção de erro, reconhecimento em vez de memória, eficiência e minimalismo.
- Acessibilidade: teclado, foco visível, rótulos e mensagens de erro, contraste WCAG AA como meta, tamanho de alvo e espaçamento adequados, feedback não apenas por cor, reduced motion.
- Uma ação principal por superfície; ações destrutivas no menu próprio, confirmação com escopo. Não empilhar modais nem perder dados ao voltar.
- Caminhos tristes obrigatórios: permissão negada, dispositivo ausente, cancelamento, falha de upload, quota, conta trocada, pasta removida, duplicação por retry, link revogado, acesso Google restrito, processamento/reprodução indisponível e trilha vazia. Não simular sucesso.
- Validar tarefas: gravar e baixar sem cadastro; criar trilha e pasta; publicar um conjunto; visitante assistir e escolher outra aula; salvar referência e reencontrá-la; revogar link; corrigir erro de sincronização. Aprovar desktop e mobile antes do código do produto.

Fontes: [NN/g](https://www.nngroup.com/articles/ten-usability-heuristics/), [WCAG foco](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible), [WCAG alvo](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum), [Contrast](https://github.com/contrastio/recorder), [ScreenREC](https://github.com/heysagnik/screenREC), [Cap](https://github.com/CapSoftware/Cap), [Drive](https://developers.google.com/workspace/drive/api/guides/folder).
