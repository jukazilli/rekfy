# ADR 006 — Links Rekfy, acesso e privacidade
Status: Proposto | 26/12/2026

## Contexto
Clientes precisam ver o vídeo em página Rekfy sem criar conta, apenas quando o dono autoriza. Vídeos de suporte podem conter dados sigilosos.

## Decisão
Privado por padrão. Ao compartilhar, explicar alcance e solicitar ação explícita; criar token aleatório de alta entropia, nunca sequência previsível. Página /v/:token deve validar estado de acesso; links revogáveis e não indexáveis, sem anúncios ou dados sensíveis em logs. Testar incorporação oficial/compatível do Drive sem exigir login do destinatário quando autorizado. Se não funcionar, informar restrição e permitir fallback de download/abertura do Drive mediante escolha; caso o critério de playback não seja atendido, reavaliar armazenamento antes de lançamento. Não contornar restrições do Google ou administrativas.

## Alternativas
Link Drive direto (menos valor de marca); hosting próprio com autorização efetiva (custo a validar); proxy usando credencial do dono para contornar restrições (rejeitado).

## Consequências e validação
Revogar link Rekfy não garante revogação do acesso direto ao Drive: tratar permissões separadamente e só alterá-las com ação expressa do dono, sem remover acessos legítimos. Testar aba anônima, organização com restrições, terceiros sem permissão, arquivo excluído, links antigos, cache e abuso. Evitar exposição de senhas, documentos, notificações de clientes; aviso pré-gravação e consentimento do remetente. Validar requisitos de privacidade/LGPD antes do lançamento. [Permissões Drive](https://developers.google.com/workspace/drive/api/guides/manage-sharing).
