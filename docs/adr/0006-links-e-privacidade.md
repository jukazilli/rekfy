# ADR 006 — Links Rekfy, acesso e privacidade
Status: Decisão de compartilhamento aprovada; integração a validar | 26/12/2026

## Contexto
Clientes precisam ver o vídeo em página Rekfy sem criar conta, apenas quando o dono autoriza. Vídeos de suporte podem conter dados sigilosos. Trilha é conjunto ordenado de vídeos publicados, não acesso a toda a pasta física. Conservar resourceKey/webViewLink retornados quando aplicável.

## Decisão
Privado por padrão. Ao compartilhar, explicar alcance e solicitar ação explícita; criar token aleatório de alta entropia, nunca sequência previsível. Padrão escolhido na ação Compartilhar: Google permission type=anyone, role=reader, allowFileDiscovery=false, somente quando permitido e confirmado pelo usuário; modo restrito respeita permissão existente. Nunca alterar permissão de raiz/pasta inteira automaticamente. Páginas /v/:token (vídeo) e /t/:token (trilha) deve validar estado de acesso; links revogáveis e não indexáveis, sem anúncios ou dados sensíveis em logs. Testar incorporação oficial/compatível do Drive sem exigir login do destinatário quando autorizado. Se não funcionar, oferecer Abrir no Google Drive / Solicitar acesso (fluxo nativo quando disponível). Não tentar ler estado cross-origin nem usar credenciais do dono para reproduzir; não garantir autoplay/progresso no embed. Se playback não atender, reavaliar UX antes de lançamento, mantendo custódia Drive. Não contornar restrições do Google ou administrativas.

## Alternativas
Link Drive direto (menos valor de marca); hosting próprio (fora do MVP, exigiria nova aprovação); proxy usando credencial do dono para contornar restrições (rejeitado).

## Consequências e validação
Revogar link Rekfy não garante revogação do acesso direto ao Drive: tratar permissões separadamente e só alterá-las com ação expressa do dono, sem remover acessos legítimos. Testar aba anônima, organização com restrições, terceiros sem permissão, arquivo excluído, links antigos, cache e abuso. Evitar exposição de senhas, documentos, notificações de clientes; aviso pré-gravação e consentimento do remetente. Validar requisitos de privacidade/LGPD antes do lançamento. [Permissões Drive](https://developers.google.com/workspace/drive/api/guides/manage-sharing).
