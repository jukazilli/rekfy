# Plano e status de execução — Rekfy

Atualizado em: 27/12/2026

## Resumo dos Gates
| Gate | Estado | Detalhe |
|---|---|---|
| Gate 0 — Discovery e ADRs | Concluído | Discovery v1.1 e ADRs 0001–0012 publicados. |
| Gate 1 — PoC técnica | Parcial (pendente validação real longa) | Núcleo ScreenREC seletivo integrado ao app; validação sintética concluída. Gravações reais de 10–30 min em desktop real e conta Google Workspace restritiva seguem pendentes de teste manual. |
| Gate 2 — Protótipo de UX | Superado pelo MVP real | Protótipo v01 serviu de base; UX real implementada em React/Vite. |
| Gate 3 — Implementação do MVP | Concluído e publicado | Em produção em `https://rekfy.satortenet.com` (Worker + Static Assets + Hyperdrive + Neon RLS + SSO Satortenet + Google Drive GIS). |
| Gate 4 — Comercial / Editorial | Em andamento | Landing e Blog editorial estilo BBC SSR ativos em produção com 6 artigos e `ads.txt`. Aguardando expansão editorial e aprovação/acompanhamento oficial do Google AdSense. |

## Histórico de endurecimento e fechamento (27/12/2026)

### Bloco 1 — Segurança, Privacidade & Compliance (`1ba3bbf`)
- `scripts/db-cli.mjs`: normalização LF nos checksums, TLS estrito (`ssl: true`) e check RLS #9 para itens salvos na biblioteca.
- `db/004_security_compliance.sql`: aplicada no Neon; zerou `playlist_items.share_token`, otimizou `check_public_share_rate_limit` (limpeza probabilística) e adicionou `list_user_playlist_items()` + `resolve_saved_playlist_item(uuid)`.
- `worker/index.ts`: validação estrita de `webViewLink` (`drive.google.com` / `docs.google.com`) e IDs do Drive; `sanitizeReturnTo` bloqueando `/api/*`; rate limit fail-closed e aplicado em `POST /api/v1/library/save`; rota `GET /api/v1/library/items/:itemId/resolve`; `try/catch` global na API e no OIDC callback.
- `worker/blog.ts`: proxy `/media/*` restrito ao prefixo `rekfy`, allowlist de imagens (`avif`/`webp`/`png`/`jpeg`) e `Content-Security-Policy: default-src 'none'; sandbox`; `503` sem cache e sem AdSense em falha de upstream; CSP do AdSense atualizada.
- Páginas legais e headers: seção AdSense/cookies e canal oficial `satortenet.com/contato` em `/privacidade` e `/termos`; `"/"` em `run_worker_first` para garantir `noindex` em staging; `/biblioteca/*` com `noindex, nofollow` e `private, no-store`.

### Bloco 2 — Bugs Críticos do Criador e Estabilidade (`ff72686`)
- `src/types/driveSession.ts` + `src/App.tsx`: `handleConnectDrive` retorna `DriveSessionContext | null`, eliminando stale closures na primeira conexão Google Drive em `RecorderView`, `TrailsView`, `VideosView` e `TrailDetailView`; `recorderTrailId` é limpo na navegação.
- Proteção contra dessincronização Neon × Drive: rename, move e publish em modo `anyone` abortam com aviso quando o usuário cancela o popup OAuth.
- `src/recorder/webmDuration.ts`: patch de duração lê apenas o header de 64 KB (`blob.slice`), eliminando risco de OOM em gravações longas.
- `src/recorder/chunkStorage.ts` + `src/recorder/useRecorderEngine.ts`: OPFS mantém `FileSystemWritableFileStream` aberto com flush a cada 15 chunks (e no 1º chunk/close), `durationMs` é persistido progressivamente em cada `appendChunk`, e `draft.close()` fecha handles OPFS/IDB de forma idempotente.
- Links estáveis (ADR 011): `GET /api/v1/trails/:id/share` e `POST .../share` preservando o link ativo por padrão (`rotate: false`) e rotacionando apenas sob `rotate: true`; `POST /api/v1/videos` trata `idempotencyKey` existente sem `23505`.

### Bloco 3 — Acabamento de Produto, Blog, CI e Documentação
- `TrailsView`: busca e filtro por status (`Ativas`, `Arquivadas`, `Todas`) e badge `Arquivada`.
- `TrailDetailView`: arquivar/reativar trilha com confirmação, ações contextuais por aula (abrir no Drive, renomear, mover), reconciliação de pasta + vídeos individuais (`unavailable`/restauração) e opção explícita de mover arquivos para `Sem trilha` ao excluir trilha com vídeos.
- `LibraryView` + `ViewerView`: renomear playlist, confirmação antes de excluir, reordenação de itens (`↑`/`↓`), modal para escolher playlist e nome pessoal (alias) ao salvar no player.
- `VideosView` + `RecorderView` + `App`: busca/filtros por trilha e status, lista completa de rascunhos locais recuperáveis e tela 404 para rotas inválidas na SPA.
- `worker/blog.ts`: suporte a blocos de código cercados (```` ``` ````) com escaping XSS e `<hr />`.
- CI: script `pnpm check` e workflow `.github/workflows/ci.yml`.

## Pendências externas fora do repositório
- Teste manual real de gravação de 10–30 min em Chrome/Edge/Firefox/Safari desktop com áudio real e webcam, e upload retomável simulando perda de conexão.
- Teste integrado em conta Google Workspace corporativa com política de compartilhamento externo restritiva.
- Verificação/publicação do app OAuth no Google Cloud Console (fora do modo *Testing*).
- Acompanhamento da aprovação e veiculação do Google AdSense no painel do Google.
- **Deploy / Push:** os commits dos Blocos 1–3 na branch `main` aguardam revisão/publicação no Cloudflare Worker (`pnpm cf:deploy:prod`).
