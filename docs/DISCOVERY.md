# Rekfy — Discovery consolidado v1.0

Data: 26/12/2026 | Estado: discovery estático, hipóteses a validar

## Problema e proposta
Profissionais de suporte, implantação e TI precisam demonstrar procedimentos, reproduzir erros e orientar clientes rapidamente, sem reuniões ou longas mensagens. A Rekfy propõe: **grave, revise, compartilhe e reutilize**. A ferramenta será independente de nichos adjacentes; não haverá um conjunto de gravadores diferentes no MVP.

Público: analistas de suporte, consultores de ERP, implantação/onboarding, equipes de QA e TI. O remetente envia uma orientação assíncrona; o destinatário abre o link sem precisar de conta, quando o compartilhamento estiver permitido. Com conta Satortenet, poderá guardar referências em playlists e atribuir seus próprios nomes sem alterar o vídeo de origem.

## Bases open source
Consulta ao GitHub em 26/12/2026; estrelas são indicadores de adoção, não qualidade ou viabilidade comercial.

| Projeto | Estrelas | Licença | Adequação |
|---|---:|---|---|
| [Contrast Recorder](https://github.com/contrastio/recorder) | 414 | MIT | Candidato primário: React/TS/Vite, captura, composição, áudio, pausa. Chrome como alvo inicial. |
| [ScreenREC](https://github.com/heysagnik/screenREC) | 292 | MIT | Alternativa e fonte seletiva de hooks, tratamento de erros e armazenamento local. Next/Express não serão importados automaticamente. |
| [Screenity](https://github.com/alyssaxuu/screenity) | 19.124 | GPL-3.0 | Referência funcional de extensão, countdown e Drive; não importar código no MVP. |
| [Cap](https://github.com/CapSoftware/Cap) | 27.150 | Predominantemente AGPL-3.0; alguns crates MIT | Referência de compartilhamento e biblioteca; aplicativo desktop e arquitetura pesada. |
| [RecordRTC](https://github.com/muaz-khan/RecordRTC) | 6.911 | MIT | Biblioteca complementar, apenas se houver necessidade comprovada. |

Arquivos inspecionados: Contrast [recording.tsx](https://github.com/contrastio/recorder/blob/main/src/contexts/recording.tsx), [screenshare.tsx](https://github.com/contrastio/recorder/blob/main/src/contexts/screenshare.tsx), [audioMixer.ts](https://github.com/contrastio/recorder/blob/main/src/services/audioMixer.ts), [composer.ts](https://github.com/contrastio/recorder/blob/main/src/services/composer.ts) e [countdown.tsx](https://github.com/contrastio/recorder/blob/main/src/contexts/countdown.tsx); ScreenREC [useRecording.ts](https://github.com/heysagnik/screenREC/blob/master/apps/web/src/hooks/useRecording.ts), [useMediaStreams.ts](https://github.com/heysagnik/screenREC/blob/master/apps/web/src/hooks/useMediaStreams.ts), [useVideoStorage.ts](https://github.com/heysagnik/screenREC/blob/master/apps/web/src/hooks/useVideoStorage.ts).

Limitações observadas: Contrast usa VP9 fixo, acumula chunks em memória e baixa diretamente ao finalizar; a composição requer APIs específicas. ScreenREC tem serviços e dependências de conversão que exigem avaliação isolada. Nenhuma base foi executada, auditada integralmente ou importada.

## MVP — requisitos funcionais
| ID | Requisito |
|---|---|
| RF01 | Capturar tela, janela ou aba mediante seleção nativa; microfone, áudio da fonte quando disponível, webcam opcional. |
| RF02 | Countdown de 5 segundos após permissões; cancelar, pausar, retomar, finalizar e mostrar duração. |
| RF03 | Revisar vídeo localmente, nomear, baixar ou descartar com confirmação. |
| RF04 | Login Satortenet apenas para recursos de conta; conectar/desconectar Drive separadamente. |
| RF05 | Upload retomável ao Drive do proprietário, progresso, cancelar/tentar novamente e preservar cópia local até sucesso confirmado. |
| RF06 | Gerar link curto, visualizar vídeo via página Rekfy quando viável, permitir revogar link e tratar arquivo indisponível. |
| RF07 | Meus vídeos: listar, consultar, renomear, gerenciar compartilhamento e excluir referência; excluir arquivo do Drive só mediante ação distinta e confirmação. |
| RF08 | Playlists: criar, listar, renomear, excluir, incluir/remover/reordenar referências; título pessoal não altera original. |
| RF09 | Landing e blog de suporte/TI com conteúdo útil, CTA para ferramenta e espaços de anúncios somente onde apropriado. |

## RNF e restrições
- HTTPS, permissões explícitas de câmera/microfone/tela; liberar tracks, URLs temporárias e AudioContext no final.
- Alvo inicial desktop Chrome/Edge; Firefox/Safari e visualização móvel sujeitos à matriz de testes; não prometer captura em celular.
- Captura local sem envio silencioso, política de dados clara, mínimo acesso OAuth, segredos fora do cliente, autorização por dono e links aleatórios não enumeráveis.
- Recuperação local por chunks, controle de quota/memória, detecção de MIME suportado, legibilidade de textos em ERP e sincronização A/V.
- UX própria, Poppins, acessibilidade, estados de erro e retorno; páginas públicas indexáveis, player/biblioteca não indexados.
- Cloudflare + Neon + conta central Satortenet como proposta, sem provisionamento antecipado e sem armazenar binários no banco.
- Não prometer gravação ilimitada, todos os navegadores, reprodução anônima do Drive ou aprovação AdSense antes de validar.

## Aquisição e monetização
AdSense nas páginas públicas/blog, sem publicidade na gravação, preview ou reprodução de clientes. Hipótese de aquisição: analista grava → compartilha → destinatário conhece a Rekfy → novo uso. Medir visitas qualificadas, início/conclusão de gravação, downloads, compartilhamentos, retorno e receita por sessão sem registrar conteúdo das telas.

Temas candidatos: gravar tela com áudio; gravador online sem instalação; enviar vídeos a clientes; documentar ERP; reproduzir bugs; criar tutoriais de suporte; base de conhecimento em vídeo. Volumes, concorrência, receita, políticas e aprovação AdSense ainda não validados. Não confundir estrelas de GitHub com demanda de busca.

Fora do MVP: IA, transcrição, extensão, desktop, editor avançado, anotações ao vivo e outras ferramentas. Fontes técnicas: [MDN Screen Capture](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia), [MediaRecorder MIME](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static), [Drive uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads), [Drive OAuth](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Drive permissions](https://developers.google.com/workspace/drive/api/guides/manage-sharing), [MIT](https://opensource.org/license/mit).
