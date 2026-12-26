# Rekfy — PoC de motores de gravação | 26/12/2026

**Estado:** prova de conceito isolada autorizada; comparação funcional parcial executada. Não é implementação do produto, aprovação de segurança, teste de sistema operacional real ou validação do Google Drive.

## 1. Origem verificável
| Projeto | SHA upstream fixado | Licença | Recuperação |
|---|---|---|---|
| [Contrast](https://github.com/contrastio/recorder/tree/4cb8e882618cfe65d3aea5e9717982ca3ae16e69) | 4cb8e882618cfe65d3aea5e9717982ca3ae16e69 | MIT (Contrast, 2023) | 106/108 arquivos verificados pelo hash Git; omitidos 2 screenshots de README |
| [ScreenREC](https://github.com/heysagnik/screenREC/tree/f811128318f76f790695444880d1420d3b0aba69) | f811128318f76f790695444880d1420d3b0aba69 | MIT (Sagnik Sahoo, 2025) | 89/93 arquivos verificados; omitidos favicon.svg, logo.png, ogimage.png e tsconfig.tsbuildinfo |

Clone direto HTTPS falhou por certificado da cadeia TLS no ambiente. Não desativamos segurança: recuperamos snapshots pela API GitHub, verificamos SHA de cada blob. Não são clones completos nem forks; arquivos de terceiros permaneceram em scratch, sem publicação no Git Rekfy. Não copiar fontes, marca e assets sem a revisão de licença correspondente. Os dois arquivos LICENSE dos snapshots foram preservados.

## 2. Ambiente e builds
Node 24.24.0, pnpm 11.25.0, Chromium Headless 158.0.8127.0 Linux com Playwright, ffprobe/ffmpeg só para inspeção local. Fontes sintéticas 960×540 a 30fps, webcam canvas 320×240, dois tons de teste independentes (440/660 Hz) para distinguir mic e áudio compartilhado, sem dados de clientes. Bloqueado acesso externo do navegador na execução. Teste não usa gravação de desktop real.

| Teste | Contrast | ScreenREC |
|---|---|---|
| Instalação | Yarn falhou no fetching/cache; pnpm import do yarn.lock + install frozen/ignore-scripts funcionou (resolução não idêntica garantida) | pnpm install frozen/ignore-scripts funcionou, usando lock fornecido |
| Type-check | Primeiro falhou por import direto de @emotion/cache não declarado (e tipo afetado); link local ao pacote transitivo 11.11.0 resolveu | Passou |
| Build | Vite build passou após link local de dependência; 384 kB JS minificado / 124 kB gzip | Build original falhou ao buscar Geist/Geist Mono do Google Fonts; build passou após retirar referências de fonte remota e analytics só na cópia local, usando shim de interface de rede exigido pelo ambiente |
| UI | Página completa abriu, cinco botões, sem pageerror | Página /record carregou, iniciou com tela sintética e preview funcional após pausa/retomada; 4 erros de recurso bloqueado/404 por assets/externos omitidos; não é aprovação visual |
| Auditoria produção | Timeout, inconclusiva | Retorno JSON com 6 low, 34 moderate, 28 high, 5 critical; processo expirou após emitir resultado; snapshot com Next.js/Express e dependências não pode ser reutilizado integralmente. Não implica que módulos selecionados tenham os mesmos riscos |

Ambiente: node:os.networkInterfaces falhou no Next dev; shim local retornou loopback apenas quando a API falhou. Nenhum ajuste foi publicado no projeto upstream ou usado em produção.

## 3. Matriz de testes do motor
Harness independente reuniu os hooks/contextos upstream sem reescrever o motor: Contrast RecordingProvider + StreamsProvider + LayoutProvider, composer e audioMixer; ScreenREC useRecording, useMediaStreams e workerStreamCombiner (worker compilado isoladamente). Bundle de teste com React 18, não uma integração final de versões. Playwright consumiu o bundle em origem HTTPS virtual local, registrou dados reais do MediaRecorder. Em teste de UI ScreenREC, getDisplayMedia foi substituído por fonte sintética (não representa permissões nativas reais).

| Cenário | Contrast | ScreenREC |
|---|---|---|
| Tela + duas fontes de áudio, pausa/retomada | PASS, 115.811 bytes | PASS, 161.310 bytes |
| Tela + webcam + duas fontes de áudio, pausa/retomada | PASS, 151.190 bytes | PASS, 157.853 bytes |
| Arquivos 960×540, VP9 + Opus | PASS | PASS |
| Decodificação FFmpeg e inspeção visual de frame | PASS; alerta DTS não monotônico em arquivo de tela | PASS; webcam espelhada conforme código |
| FFT do áudio (presença dos dois tons) | PASS nas duas amostras | PASS nas duas amostras; níveis diferentes |
| Stream vazio | Não testado isoladamente | PASS, rejeita STREAM_INACTIVE |
| Negação de tela | Não testado | PASS simulada, retorna error.type=screen e isScreenShared=false |
| 60 s tela + dois áudios | PASS, 2.168.100 bytes; duração do container 59,976 s | PASS, 3.136.774 bytes; último PTS de vídeo 60,182 s |
| 10 e 30 min, uso de RAM total/browser, drift A/V quantitativo | Pendente | Pendente |

A medição de 60 s ocorreu com os dois testes em paralelo (fontes sintéticas); JS heap reportado 10.000.000 bytes constante, grosseiro/truncado e **não útil para provar consumo de RAM**. Não classificar qualidade, eficiência ou tamanho de arquivos com base em amostras pequenas. ScreenREC emite chunks a cada segundo mas guarda todos em memória; WebM das amostras não tinha duração no cabeçalho/container (último PTS disponível). Resolver finalização, seek/duração e recuperação de longas gravações no MVP. Contrast tem duração no container nas amostras, porém usa codec fixo; alerta DTS precisa ser investigado. As quatro amostras mostram tela; as duas com webcam mostram overlay nas condições sintéticas, sem teste físico.

UI ScreenREC: início após aproximadamente 3,927 s (contagem de 3 s + inicialização), tamanho 87.221 bytes, preview 960×540, source track ended após stop. Não cumpre a contagem obrigatória de 5 s. Contrast usa animação CSS de 4 s com deslocamento, não garante a regra de 5 s. Testes de núcleo confirmaram tracks originais de áudio/vídeo ainda vivas após encerramento isolado/cleanup parcial; harness encerrou todas explicitamente. ScreenREC UI encerrou a fonte de vídeo no cenário sintético; não prova limpeza de todas as fontes, contextos/mixagem e workers.

## 4. Recomendação de seleção
**ScreenREC como fonte primária de módulos do motor; shell original TypeScript/React/Vite.** Contrast como referência técnica e fallback. Não copiar repositórios inteiros nem combinar dois MediaRecorders. A escolha é recomendada, não implantação nem aprovação de importação.

- [useRecording.ts](https://github.com/heysagnik/screenREC/blob/f811128318f76f790695444880d1420d3b0aba69/apps/web/src/hooks/useRecording.ts): recorder, fallback MIME, pause/retoma e erros; corrigir estados concorrentes, chunks e stop por evento.
- [useMediaStreams.ts](https://github.com/heysagnik/screenREC/blob/f811128318f76f790695444880d1420d3b0aba69/apps/web/src/hooks/useMediaStreams.ts): lifecycle de fonte, tratar ended/negação e limpar listeners.
- [workerStreamCombiner.ts](https://github.com/heysagnik/screenREC/blob/f811128318f76f790695444880d1420d3b0aba69/apps/web/src/utils/workerStreamCombiner.ts) e backgroundRenderer.worker.ts: passagem direta para fonte única; composição de webcam e mix. Fechar AudioContext e manter cleanup explícito do resultado no runtime.
- [useVideoStorage.ts](https://github.com/heysagnik/screenREC/blob/f811128318f76f790695444880d1420d3b0aba69/apps/web/src/hooks/useVideoStorage.ts): referência OPFS (arquivos locais de projeto). Não assumir que recupera chunks de gravação em curso; adaptar/testar persistência.
- Contrast [audioMixer](https://github.com/contrastio/recorder/blob/4cb8e882618cfe65d3aea5e9717982ca3ae16e69/src/services/audioMixer.ts) e [composer](https://github.com/contrastio/recorder/blob/4cb8e882618cfe65d3aea5e9717982ca3ae16e69/src/services/composer.ts): alternativas de referência. Contrast depende de TrackProcessor/Generator mesmo com fonte única, Document PiP e VP9 fixo; fluxo baixa automaticamente.
- Não importar Next, Express, FFmpeg de servidor, analytics Umami, assets, branding, editor pesado ou lockfile integral. A função convertToMp4 API do ScreenREC envia blob ao backend; viola a custódia prevista para Rekfy. Exportar MIME nativo quando suportado e testar playback, não inventar MP4 suportado universalmente.
- Adaptações bloqueantes: countdown 5 s após permissão; guardar stream/chunk local progressivo quando possível; state machine clara incluindo cancel/ended/error/finalizing; finalização idempotente por evento; não perder blob antes de salvar; controle privacidade e limpeza de todos os recursos; codec/bitrate ajustáveis, legibilidade ERP; corrigir webm duration/seek; auditoria dependências e licenças, pin SHA e THIRD_PARTY_NOTICES antes de importação.

## 5. Gaps / próximo gate
- Desktop real Windows/macOS/Linux Chrome/Edge: seleção de aba/janela/tela, áudio real do sistema/mic, permissões/cancelamento e captura em segundo plano. Firefox/Safari por matriz de capacidade, não prometer equivalência.
- Gravações 10/30 min com RAM total, CPU, tempo, A/V drift, quota/refresh/encerramento e persistência OPFS/IndexedDB, teste duração/seek do container.
- Validação Drive **não realizada**: não há credenciais OAuth da aplicação nem conta de teste autorizada acessível neste ambiente. Teste prévio informado pelo responsável continua evidência inicial; validar num origin autorizado, pessoal/Workspace, estrutura de trilha e upload resumable, permissões de leitor por vídeo, iframe e fallback. Nenhum projeto Google, Neon, Cloudflare ou domínio modificado.
- Aprovar recomendação de base e validar com titular o [protótipo navegável v01 já entregue](../design/prototypes/rekfy/v01/README.md) antes da implementação. Identificar banco Neon existente antes de migrações.
- Prova de conceito não fecha gate integral; não publicar ou prometer desempenho, segurança, compatibilidade, Drive ou gravação ilimitada com evidências parciais.

Evidência de testes sintéticos: [results.json](results.json). Arquivos WebM de teste e logs brutos permaneceram apenas em scratch, sem mídia no Git.
