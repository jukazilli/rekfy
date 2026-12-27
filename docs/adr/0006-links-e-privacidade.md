# ADR 006 — Links Rekfy, acesso e privacidade
Status: Endurecimento de segurança implementado e validado em staging (26/12/2026); validação em Workspace/anônimo pendente

## Contexto
Clientes precisam ver o vídeo em página Rekfy sem criar conta, apenas quando o dono autoriza. Vídeos de suporte podem conter dados sigilosos. Trilha é conjunto ordenado de vídeos publicados, não acesso a toda a pasta física. Conservar resourceKey/webViewLink retornados quando aplicável.

## Decisão
Privado por padrão. Ao compartilhar, explicar alcance e solicitar ação explícita; criar token aleatório de **256 bits** (`crypto.getRandomValues(32)`), armazenando **somente o digest SHA-256** no banco. Padrão escolhido na ação Compartilhar: Google permission `type=anyone`, `role=reader`, `allowFileDiscovery=false`, somente quando permitido e confirmado pelo usuário; modo restrito respeita permissão existente. Nunca alterar permissão de raiz/pasta inteira automaticamente.

### Endurecimento de segurança implementado (`db/003_security_hardening.sql` + Worker + `public/_headers`)
- **Zero vazamento de token via `Referer`:** `Referrer-Policy: no-referrer` em `worker/index.ts`, `public/_headers` e `index.html`, além de `referrerPolicy="no-referrer"` no `iframe /preview`.
- **Headers defensivos:** `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `X-Permitted-Cross-Domain-Policies: none`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` e `CSP` restrita.
- **CSRF estrito:** mutações (`POST`/`PATCH`/`DELETE`) exigem `Origin === requestUrl.origin` **ou** `Sec-Fetch-Site: same-origin` (requisições sem ambos retornam `403`).
- **Isolamento de trilha e vídeo no banco (`RLS` + trigger):** `resolve_public_trail_share` exige `v.trail_id = t.id`; trigger `trg_videos_trail_change_cleanup` remove automaticamente o vídeo dos links da trilha antiga ao ser movido; arquivar trilha revoga seus links ativos; revogar vídeo limpa `trail_share_videos` e volta para `private`.
- **Validação estrita de propriedade no Worker:** `POST /trails`, `POST /videos`, `PATCH /videos/:id` e `POST /trails/:id/share` verificam existência/pertencimento sob RLS (rejeitando `videoIds` que não pertençam à trilha).
- **Anti-enumeração de links públicos:** `check_public_share_rate_limit` (60 req/min por hash SHA-256 do IP) retornando `429` + `Retry-After: 60`.
- **Higiene do token OAuth no cliente:** token GIS exclusivamente em memória, limpo no evento `pagehide`, e sessões de upload resumable descartadas ao sair da tela ou desconectar o Drive; troca de conta Google reinicia referências de pastas em memória.

## Alternativas
Link Drive direto (menos valor de marca); hosting próprio (fora do MVP, exigiria nova aprovação); proxy usando credencial do dono para contornar restrições (rejeitado).

## Consequências e validação
Revogar link Rekfy não garante revogação do acesso direto ao Drive: tratar permissões separadamente e só alterá-las com ação expressa do dono, sem remover acessos legítimos. Testar aba anônima, organização com restrições, terceiros sem permissão, arquivo excluído, links antigos, cache e abuso. Evitar exposição de senhas, documentos, notificações de clientes; aviso pré-gravação e consentimento do remetente. Validar requisitos de privacidade/LGPD antes do lançamento. [Permissões Drive](https://developers.google.com/workspace/drive/api/guides/manage-sharing).
