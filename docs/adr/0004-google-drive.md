# ADR 004 — Google Drive como destino opcional
Status: Proposto | 26/12/2026

## Contexto
Armazenamento no Drive do usuário pode reduzir custos próprios; não é serviço de streaming garantido.

## Decisão
Gravação e download locais independentes de login e Google. Para salvar na conta, solicitar consentimento OAuth separado e mínimo drive.file; não pedir acesso amplo. Upload retomável, progresso, cancelamento, retry e confirmação antes de descartar a cópia local. Persistir identificador do arquivo e estado de sincronização, não binário. Validar upload direto navegador→Drive, sem proxy de vídeos no Workers por padrão. Se OAuth exigir backend, manter tokens/segredos protegidos, nunca logá-los.

## Alternativas
Cloudflare R2/serviço de vídeo (alternativa se custo e playback justificarem); download local (fallback sempre disponível); proxy arbitrário do Drive (não adotado).

## Consequências e validação
PoC com contas pessoais e corporativas, quota cheia, revogação OAuth, arquivo removido, upload interrompido, processamento de vídeo e reprodução em navegadores/mobile. Validar política OAuth, quotas, CORS e eventual revisão da aplicação. Não publicar promessa de link anônimo funcional antes de testar. [Upload](https://developers.google.com/workspace/drive/api/guides/manage-uploads) · [Escopos](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
