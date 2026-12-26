# ADR 002 — Captura no navegador e ciclo de gravação
Status: Proposto | 26/12/2026

## Contexto
Ferramenta de suporte: baixa fricção, sem instalação, gravações legíveis e confiáveis.

## Decisão
Usar APIs nativas em HTTPS: getDisplayMedia, getUserMedia, MediaRecorder, Web Audio (mixagem) e composição de webcam quando habilitada. Detectar MIME suportado; não fixar VP9 nem prometer MP4 em todos os ambientes. Solicitar a fonte por ação direta e iniciar countdown de 5 s somente após permissões válidas. Estados: ocioso → configuração/permissão → countdown → gravando ⇄ pausado → finalizando → revisão → baixar/salvar/descartar. Erro/cancelamento são transições explícitas. Manter chunks localmente quando possível, considerar OPFS/IndexedDB conforme compatibilidade e quota; recuperar rascunhos quando possível.

## Alternativas
Extensão/app nativo (mais alcance, mais instalação); transcodificação no servidor desde o início (custo e privacidade).

## Consequências e validação
Chrome/Edge desktop prioritários; áudio do sistema depende da fonte/OS/navegador. Informar indisponibilidade. Interromper por fim do compartilhamento, negar permissão, falha de encoder/dispositivo, falta de espaço; preservar conteúdo recuperável e limpar tracks, workers e contextos. Testar tela estática, áudio misto, pausa, gravação longa, resolução/legibilidade, drift A/V e preview. Avaliar compatibilidade de formatos no player antes de impor conversão. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia).
