# ADR 011 — Trilhas físicas no Drive e listas pessoais sem cópias
Status: Escopo solicitado pelo responsável; regras propostas, implementação pendente | 26/12/2026

## Contexto
Criadores organizam materiais por treinamento e devem poder manter pastas pelo Drive. Espectadores guardam referências, sem adquirir propriedade do arquivo.

## Decisão
Criar raiz "Rekfy" sob demanda em Meu Drive da conta conectada. Cada trilha própria é subpasta imediata da raiz, com título e ID persistido, uma subpasta reservada "Sem trilha" para upload avulso. Criar, renomear e mover pela UI via Drive API. IDs estáveis e appProperties de identidade/operação, sem inferir por nome; verificar antes de repetir operação incerta. Pasta por trilha física; ordem pedagógica mantida no Neon por posição. Um arquivo só pode ter uma pasta mãe; mudar trilha é mover (addParents/removeParents), não duplicar. Playlist pessoal referencia vídeo/trilha já publicados, não cria pastas nem arquivos. Limitar MVP a um nível de subpastas. Não usar atalhos, Shared Drives ou migração de arquivos arbitrários sem validação específica.

## Consistência e CRUD
- Criar pasta/arquivo, confirmar resposta Google e persistir metadata com chave idempotente. Em falha parcial, estado pendente/recuperável e reconciliação por appProperties; não duplicar. Autorização vigente e conta correta para mutações.
- Renomear/mover por ID; não mudar título pessoal nem ordem quando usuário renomeia externamente. Atualizar nome operacional ao consultar/sincronizar quando autorizado, mostrar divergência se houver. Não varrer Drive completo; drive.file limita ao que o app criou ou foi autorizado. Conteúdo adicionado manualmente pode precisar de Picker/adoção explícita posterior.
- Pasta renomeada/movida externamente: reconhecer por ID, mostrar local diferente, oferecer manutenção, jamais recriar automaticamente só pelo nome. Pasta removida: aviso e recriação apenas após confirmação; arquivos indisponíveis preservam referências históricas. Revogação OAuth não é exclusão.
- Excluir trilha: arquivar/despublicar sem apagar arquivos por padrão. Mover arquivos para Sem trilha se escolhido, após verificação/confirmar e mostrar falhas parciais. Excluir pasta física somente se vazia, separadamente e com confirmação. Remover vídeo da trilha não apaga arquivo; lixeira Drive é ação explícita distinta do dono.
- Compartilhar trilha publica somente vídeos selecionados e confirmados; criar/verificar permissões por arquivo, não por pasta. Padrão qualquer pessoa com link/reader/sem descoberta, quando permitido. Lista publicada ordenada, inclusão posterior privada até confirmação (não publicar involuntariamente); remoção/despublicação não remove acessos diretos Google. Em falha parcial, mostrar itens indisponíveis e não afirmar publicação total. Caso permissões herdadas da pasta já existam, mostrar limite de controle efetivo do Drive.
- Reordenar no Neon com transação/controle de versão para não perder alterações concorrentes. Evitar duplicatas por conta/ID e posição consistente. Títulos de espectadores e playlists nunca alteram a origem.

## Alternativas
Pasta por playlist de espectador (duplica/expõe arquivos e não é necessário); copiar os vídeos para várias pastas (custo); compartilhar pasta toda por padrão (exposição acidental); ordem física pelo nome (manutenção ruim).

## Consequências e validação
Testes de criação, retry, mudança fora do app, conta trocada, pasta removida, arquivo movido, ordenação, publicação parcial, exclusão sem perda, alteração de permissão herdada e acesso corporativo. [Drive folders](https://developers.google.com/workspace/drive/api/guides/folder), [appProperties](https://developers.google.com/workspace/drive/api/guides/properties), [permissions](https://developers.google.com/workspace/drive/api/guides/manage-sharing).
