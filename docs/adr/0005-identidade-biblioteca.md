# ADR 005 — Identidade única, biblioteca e playlists pessoais
Status: Proposto | 26/12/2026

## Contexto
O remetente gerencia vídeos e o destinatário pode organizar referências recebidas sem copiar o original.

## Decisão
Usar identidade Satortenet; não criar auth paralela. Gravação/download anônimos; login para biblioteca, compartilhamento persistente e playlists. Modelo conceitual: identidade externa estável, drive_connection(owner_id, google_account_ref, root_folder_id), trail(owner_id, connection_id, folder_id, title, status), video(owner_id, connection_id, trail_id, provider_file_id, resource_key, title, position, publication_state), video_share(video_id, token_digest, status), trail_share(trail_id, token_digest, status), playlist(owner_id, title), playlist_item(playlist_id, target_type, target_share_id, alias, position). Relacionamentos polimórficos requerem integridade por constraints ou tabelas separadas; modelo conceitual, não migração. IDs de Drive por conta, token OAuth temporário. Índices/constraints para isolamento, consistência de posição, deduplicação por playlist quando aplicável e idempotência do upload/registro. Autorizar todas as mutações no backend.

## Alternativas
Duplicar arquivos ao salvar (custo e governança); login obrigatório na entrada (aumenta atrito).

## Consequências e validação
Trilha do criador tem pasta própria e links publicados; playlist pessoal referencia compartilhamento e não cria pasta Drive. Exclusão/arquivamento de trilha segue ADR 011. Excluir playlist/referência não altera vídeo original; renomear referência não renomeia original; excluir registro não apaga arquivo Drive automaticamente. Excluir arquivo é ação distinta do dono, com confirmação. Vídeo revogado/removido fica indisponível para referências. Validar CRUD, acesso cruzado, mudança de conta, duplicação por retry, e exclusão/retirada de consentimento. Modelo físico depende do contrato SSO.
