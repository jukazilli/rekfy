# ADR 009 — Custódia exclusivamente no Drive do proprietário
Status: Decisão de produto aprovada, implementação pendente | 26/12/2026

## Contexto
O proprietário deve controlar a gravação e a disponibilidade. O negócio da Rekfy é intermediar, não hospedar conteúdo de vídeo.

## Decisão
Capturar e manter temporariamente no dispositivo; enviar diretamente para a conta Drive escolhida. Nenhum upload, proxy, streaming, armazenamento, cópia, thumbnail de conteúdo persistida ou transcode em infraestrutura Rekfy. Neon retém apenas referências/metadados; Cloudflare entrega código e APIs. O visualizador usa Google diretamente. Google Drive é autoridade de acesso e custódia; Rekfy controla seus links e organização. Desativar referência não revoga link direto. Usuário pode pedir acesso pelo fluxo nativo do Google, sujeito ao dono/admin. Não retransmitir mídia com token do dono. Privacidade, denúncia de abuso e remoção de referências continuam responsabilidades do produto; não afirmar isenção jurídica.

## Alternativas
CDN/stream ou storage próprio; rejeitados para MVP. Download local sempre independente do Drive.

## Consequências e validação
Mensagens de indisponibilidade, preservação local, permissão explícita e fallback Google. Testes de revogação, quota, conta trocada, conteúdo excluído, política corporativa e embed. Reavaliar somente com aprovação se alguma exigência conflitar com custódia.
