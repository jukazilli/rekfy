# Rekfy — Discovery consolidado v1.1

Data: 26/12/2026 | Estado: infraestrutura e modelo de custódia aprovados pelo responsável; trilhas e UX incorporadas; PoC do motor parcialmente concluída; captura real, integração Drive e protótipo pendentes

## Problema e proposta
Profissionais de suporte, implantação e TI precisam demonstrar procedimentos, reproduzir erros e orientar clientes rapidamente, sem reuniões ou longas mensagens. A Rekfy propõe: **grave, revise, compartilhe e reutilize**. A ferramenta será independente de nichos adjacentes; não haverá um conjunto de gravadores diferentes no MVP.

Público: analistas de suporte, consultores de ERP, implantação/onboarding, equipes de QA e TI. O remetente envia uma orientação assíncrona, vídeo isolado ou trilha ordenada; o destinatário abre o link sem precisar de conta quando o compartilhamento estiver permitido. Com conta Satortenet, poderá guardar referências em playlists e atribuir seus próprios nomes sem alterar o vídeo de origem.

## Infraestrutura e custódia (rodada aprovada)
- GitHub: repositório jukazilli/rekfy, fonte versionada; CI e preview antes de merge em main.
- Cloudflare: Workers + Static Assets, API e Custom Domain rekfy.satortenet.com, TLS, secrets e cache de assets públicos. Zona existente; DNS do subdomínio ainda não encontrado na consulta de 26/12/2026. Nenhum recurso alterado.
- Neon: PostgreSQL para identidade referenciada, vínculos de Drive, trilhas, vídeos, links e playlists; driver serverless no backend, ambiente isolado. Projeto satortenet (São Paulo) encontrado; banco Rekfy já criado segundo o responsável, mas não localizado entre os recursos retornados na conexão consultada. Confirmar organização/projeto/branch/database antes de qualquer migração; não duplicar.
- Satortenet Auth: login único central; validar contrato em andamento, sem criar identidade paralela.
- Google Drive: único destino de arquivos; navegador envia diretamente, via OAuth drive.file, sem proxy, upload, transcoding ou persistência de mídia nos servidores Rekfy. Preferir Google Identity Services (tokens temporários em memória; nenhum refresh token no backend). Drive controla conteúdo e acesso. Conta pessoal e empresarial: teste prévio positivo informado pelo responsável; políticas de administradores variam. PoC da Rekfy ainda precisa validar upload, compartilhamento e reprodução integrada.
- Cloudflare/Neon Free podem permitir custo incremental inicial zero dentro das franquias; não é garantia, depende dos planos, uso compartilhado/compute e crescimento. Não contratar R2/Stream/S3, servidor de mídia ou conversão no MVP. Ver ADRs 003, 004, 009 e 010.

## Trilhas do criador e estrutura de pastas
Uma **trilha** é um conjunto ordenado de vídeos próprios, destinado ao treinamento; cada trilha corresponde a uma subpasta física criada pela interface Rekfy. Uma **playlist pessoal** guarda referências recebidas e não cria pastas nem arquivos de terceiros no Drive. O usuário pode ter ambas as experiências com a mesma conta.

```text
Meu Drive/
└── Rekfy/
    ├── Implantação ERP/
    │   ├── Acesso inicial.webm
    │   └── Configuração fiscal.mp4
    ├── Treinamento financeiro/
    │   └── Contas a pagar.webm
    └── Sem trilha/
        └── Como abrir um chamado.webm
```

A pasta de raiz e a subpasta reservada Sem trilha são criadas sob demanda; o criador cria/renomeia/move trilhas e vídeos pela Rekfy; vincular pastas por ID estável e conta Google, usar appProperties para identificadores de operação. Ordem pedagógica é metadado Neon, não ordenação alfabética do Drive. Um vídeo tem uma pasta física; referências a múltiplas coleções não duplicam arquivo. Renomear/mover pela Rekfy exige autorização Google vigente e confirmação de sucesso; reconciliação sob demanda de mudanças externas, não monitoramento constante. Criar trilha privada; ao compartilhar, aplicar permissão por vídeo (qualquer pessoa com link, leitor, sem descoberta, se autorizado), nunca tornar pública automaticamente a pasta raiz. Novos vídeos ficam privados até publicação explícita. Trilha publicada possui link estável e lista do conjunto publicado; acesso real é sempre Drive. Remover trilha não apaga arquivos silenciosamente: oferecer arquivar ou mover vídeos para Sem trilha; exclusão física separada, explícita e confirmada. Detalhes na ADR 011.

## Experiências
Criador: gravação sem cadastro → revisão → baixar ou salvar em trilha → biblioteca com Meus vídeos/Minhas trilhas → ordenar, publicar e gerenciar. Espectador: abrir link único ou trilha → player amplo à esquerda, lista ordenada à direita, sem login obrigatório; layout responsivo, foco no treinamento, opção de salvar após entrar. Referência de padrão funcional: página de reprodução de playlist do YouTube (sem copiar marca/interface), gerenciador de arquivos Google Drive, fluxos de gravação Contrast e ScreenREC, compartilhamento assíncrono Loom/Cap. UI própria Poppins, sem anúncios no player. Ver [UX-FLOWS.md](UX-FLOWS.md).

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

Limitações observadas: Contrast usa VP9 fixo, acumula chunks em memória e baixa diretamente ao finalizar; a composição requer APIs específicas. ScreenREC tem serviços e dependências de conversão que exigem avaliação isolada. PoC posterior executou ambos os núcleos em Chromium headless com fontes sintéticas, além de smoke tests de UI. Resultado recomenda ScreenREC como núcleo funcional seletivo sob React/Vite próprio, não clonar Next.js/Express. A execução, limitações e evidências estão em [RECORDER-POC.md](poc/RECORDER-POC.md). Nenhuma base foi importada para o produto; auditoria integral ainda pendente.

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
| RF08 | Playlists pessoais: criar, listar, renomear, excluir, incluir/remover/reordenar referências; título pessoal não altera original. |
| RF09 | Landing e blog de suporte/TI com conteúdo útil, CTA para ferramenta e espaços de anúncios somente onde apropriado. |
| RF10 | Trilhas do criador: criar/consultar/renomear/arquivar, criar pasta vinculada, mover vídeo para outra trilha, ordenar e compartilhar conjuntos de vídeos. |
| RF11 | Publicar/despublicar trilha e vídeo; compartilhar por link com permissão de leitor explícita, tratar publicação parcial e restrição empresarial. |
| RF12 | Visualizador de trilha: player principal, lista lateral ordenada, seleção e navegação entre aulas; no celular lista abaixo; salvar referência sem alterar origem. |
| RF13 | Reconciliar pasta/arquivo renomeado, movido, excluído ou sem acesso, sem duplicar ou sobrescrever dados; reabrir no Drive quando embed não funcionar. |

## RNF e restrições
- HTTPS, permissões explícitas de câmera/microfone/tela; liberar tracks, URLs temporárias e AudioContext no final.
- Alvo inicial desktop Chrome/Edge; Firefox/Safari e visualização móvel sujeitos à matriz de testes; não prometer captura em celular.
- Captura local sem envio silencioso, política de dados clara, mínimo acesso OAuth, segredos fora do cliente, autorização por dono e links aleatórios não enumeráveis.
- Recuperação local por chunks, controle de quota/memória, detecção de MIME suportado, legibilidade de textos em ERP e sincronização A/V.
- UX própria, Poppins, acessibilidade, estados de erro e retorno; páginas públicas indexáveis, player/biblioteca não indexados.
- Cloudflare + Neon + conta central Satortenet como stack aprovada, sem provisionamento antecipado e sem mídia em servidores/DB. Separar acesso Rekfy de permissão Drive. Não reter thumbnails de conteúdo no backend. Links não indexáveis, tokens de alta entropia e URLs Google validadas.
- Não prometer gravação ilimitada, todos os navegadores, reprodução anônima do Drive ou aprovação AdSense antes de validar.

## Aquisição e monetização
AdSense nas páginas públicas/blog, sem publicidade na gravação, preview ou reprodução de clientes. Hipótese de aquisição: analista grava → compartilha → destinatário conhece a Rekfy → novo uso. Medir visitas qualificadas, início/conclusão de gravação, downloads, compartilhamentos, retorno e receita por sessão sem registrar conteúdo das telas.

Temas candidatos: gravar tela com áudio; gravador online sem instalação; enviar vídeos a clientes; documentar ERP; reproduzir bugs; criar tutoriais de suporte; base de conhecimento em vídeo. Volumes, concorrência, receita, políticas e aprovação AdSense ainda não validados. Não confundir estrelas de GitHub com demanda de busca.

Fora do MVP: IA, transcrição, extensão, desktop, editor avançado, anotações ao vivo e outras ferramentas. Fontes técnicas: [MDN Screen Capture](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia), [MediaRecorder MIME](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static), [Drive uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads), [Drive OAuth](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Drive permissions](https://developers.google.com/workspace/drive/api/guides/manage-sharing), [MIT](https://opensource.org/license/mit).
