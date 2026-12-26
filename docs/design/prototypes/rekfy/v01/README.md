# Rekfy — protótipo navegável v01

**26/12/2026 · Gate 2 · aguardando validação do responsável.**

Abra `prototype.html` localmente em um navegador moderno. O arquivo é autocontido, com Poppins quando disponibilizada pelo navegador e fallback local; não exige backend. Os três botões no topo — Site público, Criador e Espectador — permitem alternar a perspectiva para validar a navegação. São controles de laboratório, não parte do produto final.

## Percursos para aceite

1. Site público → Começar a gravar → escolher fonte, áudio e câmera → negar e permitir captura → contagem de 5 segundos → pausar/retomar → finalizar.
2. Revisar → alterar título → escolher ou criar trilha → baixar (simulado) ou salvar → entrar na Satortenet → conectar Drive → simular falha de envio → tentar novamente → compartilhar.
3. Criador → Minhas trilhas → abrir/renomear/reordenar/mover vídeos → publicar seleção → abrir como espectador → desativar link. Vídeos novos não entram automaticamente numa publicação de trilha; os identificadores do link individual e da inclusão na trilha são conceitualmente separados.
4. Espectador → escolher aula na lateral, próxima/anterior, modo teatro → simular acesso restrito, falha de embed e revogação → entrar se desejar salvar → biblioteca → nome pessoal, playlist e remoção de referência. No celular a lista aparece abaixo.
5. Configurações → simular pasta ausente → trilha → resolver; desconectar Drive sem apagar arquivos.

## Decisões e limites
- Identidade própria: Poppins, navegação clara, fundo neutro, vermelho coral reservado a gravação/ações principais, interface fictícia de ERP como conteúdo da demonstração. Layout de player com lista de aulas, sem copiar a identidade de terceiros.
- O protótipo não captura tela nem reproduz mídia real. Permissões, login, envio, nomes/pastas, links, armazenamento e player são simulados em memória; recarregar reinicia a demonstração. Não informa resultados de OAuth ou direitos reais no Drive.
- Login adiado para salvar, não para gravar ou baixar; playlist pessoal referencia vídeos/trilhas e não cria pasta Drive. A publicação real depende de autorização por arquivo e políticas Google. O link de demonstração não é URL ativa.
- A contagem e relógio são reais apenas como temporizadores simulados. Em produção, a seleção e permissão vêm do navegador, e a integração Drive e SSO precisa de testes próprios.
- Playwright/Chromium headless: fluxo de captura simulada (negação/recuperação, contagem, pausa/retomada), título, criação da trilha, autenticação demonstrativa, falha e retry do upload, publicação, navegação do espectador, biblioteca e playlist, acesso restrito e revogação; verificação de overflow a 360 px e ausência de erros JavaScript. Revisão visual desktop 1024 px e mobile 360 px. Não equivale a auditoria de acessibilidade ou validação em aparelhos reais.
- Nenhum recurso Cloudflare/Neon/Google foi modificado. Implementação e configuração de produção ainda bloqueadas pelo aceite e as lacunas técnicas da PoC.

Referências: [UX-FLOWS](../../../UX-FLOWS.md) · [EXECUTION](../../../EXECUTION.md) · [PoC](../../../poc/RECORDER-POC.md).

## Reproduzir o smoke test
O arquivo [smoke.cjs](smoke.cjs) usa Playwright/Chromium. Em um ambiente com Node e Playwright instalados e Chromium disponível, execute `node docs/design/prototypes/rekfy/v01/smoke.cjs` na raiz do repo. O teste serve HTML local por uma rota virtual sem rede externa; grava screenshots no diretório temporário do sistema. Se usar Chromium empacotado com @sparticuz/chromium, a variável `REKFY_CHROMIUM_MODULE` pode apontar para o módulo local. A versão portátil foi executada novamente no ambiente de trabalho com Chromium headless e passou. Não instala dependências do app nem cobre captura real.
