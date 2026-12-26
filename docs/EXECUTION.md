# Plano de execução — aguardando autorização

## Gate 0 — Documentação (concluída quando publicada no Git)
Discovery consolidado, ADRs propostas e plano. **Não autoriza execução.** Sem código importado, sem infra, sem deploy.

## Gate 1 — PoC técnica (início somente após autorização)
1. Clonar Contrast e ScreenREC em workspaces/branches experimentais isolados, registrar URL, SHA, licença, versão de runtime e lockfile. Verificar dependências e avisos; rodar build/testes.
2. Exercitar ambos com a mesma matriz de testes e registrar evidências, navegador/OS, formato, duração, memória, tamanho e erro observado. Escolher base somente após comparação objetiva. Testes manuais com dados fictícios, nunca telas de clientes.
3. Validar viabilidade de Drive separadamente (conta de teste autorizada, sem credenciais no Git ou criação de recursos de produção). Se não houver condições de testar OAuth/playback, registrar bloqueio, não simular sucesso.
4. Atualizar ADRs e submeter a escolha e limitações ao responsável.

| Teste | Critério mínimo |
|---|---|
| Captura | Selecionar aba/janela/tela, negar/cancelar e recuperar sem travar. |
| Countdown | 5 s depois da permissão; cancelamento não deixa câmera/mic ativos. |
| Controle | Pausar, retomar, parar pelo navegador ou app, revisar/baixar arquivo válido. |
| Áudio | Mic, áudio compartilhado quando disponível, ambos; volume inteligível e sem duplicação. |
| Webcam | Opcional e composição correta; lidar com desconexão/negação. |
| Qualidade | Texto de ERP legível, vídeo reproduzível, sincronização A/V. Medir em 1/10/30 min como cenários propostos, sem promessa de duração ilimitada. |
| Resiliência | Falha de codec, ausência de dispositivo, refresh/fechamento, quota; aviso e recuperação quando tecnicamente possível. |
| Drive | Retomar upload, falha de rede/quota/consentimento, não perder cópia local. |
| Link | Playback em visitante sem conta quando autorizado, restrição corporativa, revogação, arquivo apagado e fallback claro. |

## Gate 2 — Protótipo navegável e validação de UX
Landing editorial, configuração, countdown, gravação, revisão, biblioteca, playlists, compartilhamento e player. Estados de permissão, vazio, erro e confirmação de exclusão. Apresentar ao responsável e aguardar aprovação.

## Gate 3 — Implementação incremental
- Importar módulos selecionados com licença e manifesto de origem (THIRD_PARTY_NOTICES.md); UI própria; monitorar memória/codec.
- Testar CRUD e autorização: sessão, vídeo, playlists, aliases e compartilhamentos. Integração com SSO Satortenet sem duplicar contas. Confirmar infra e custos antes de provisionar.
- Google Drive e player somente com condições validadas; segredos fora do Git, tratamento de token, retry, estados, revogação.
- Publicação de preview, teste de regressão, teste manual do responsável, domínio de produção e rollback documentado.

## Gate 4 — Comercial
Validar demanda via ferramentas de palavras-chave, concorrentes e oportunidades; conteúdo útil focado em suporte/TI. Verificar políticas e elegibilidade AdSense; não montar anúncios no player/gravador. Publicar landing/blog somente com comunicação compatível com funcionalidades comprovadas.

## Definição de pronto do MVP
Fluxo de gravação/download testado no desktop alvo; dados/privacidade protegidos; CRUD e compartilhamento validados; testes e limitações documentados; custos e infraestrutura aprovados; UX revisada pelo responsável. Funcionalidades do Drive/player bloqueadas ou limitadas não podem ser vendidas como prontas.
