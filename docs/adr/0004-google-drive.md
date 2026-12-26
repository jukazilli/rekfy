# ADR 004 — Google Drive como destino opcional
Status: Decisão de custódia aprovada; integração a validar | 26/12/2026

## Contexto
Armazenamento no Drive do usuário pode reduzir custos próprios; não é serviço de streaming garantido.

## Decisão
Gravação e download locais independentes de login e Google. Para salvar na conta, solicitar consentimento OAuth separado e mínimo drive.file; não pedir acesso amplo. Upload retomável, progresso, cancelamento, retry e confirmação antes de descartar a cópia local. Persistir identificador do arquivo e estado de sincronização, não binário. Upload direto navegador→Drive é requisito, não utilizar proxy, hospedagem ou transcode na Rekfy. Preferir Google Identity Services, token temporário em memória, sem refresh token persistido; consentimento para a conta escolhida separado do SSO. Se for necessário validar metadados/identidade no backend, limitar uso de autorização à operação, sem acesso ao conteúdo ou retenção de token. Nunca logar token ou URI de upload. Criar raiz Rekfy e subpasta por trilha sob demanda (ADR 011).

## Alternativas
Cloudflare R2/serviço de vídeo (fora do MVP; qualquer mudança de custódia exige nova aprovação); download local (fallback sempre disponível); proxy de vídeo (rejeitado).

## Consequências e validação
Teste pessoal e Workspace informado pelo responsável; PoC integrada com contas pessoais e corporativas, quota cheia, revogação OAuth, arquivo removido, upload interrompido, processamento de vídeo e reprodução em navegadores/mobile. Validar política OAuth, quotas, CORS e eventual revisão da aplicação. Não publicar promessa de link anônimo funcional antes de testar. [Upload](https://developers.google.com/workspace/drive/api/guides/manage-uploads) · [Escopos](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
