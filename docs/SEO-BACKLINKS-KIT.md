# Kit de Backlinks, Diretórios e Search Console (Rekfy + Tic)

Guia prático com textos prontos (copiar e colar) para destravar os primeiros sinais de autoridade externa e acelerar a indexação orgânica do ecossistema Satortenet no Google.

---

## 1. Diretórios de Software (AlternativeTo.net e SaaSHub)

### Rekfy (cadastrar como alternativa ao Loom, Apowersoft, ScreenPal, Screencastify e Canva)
- **Nome:** Rekfy
- **URL:** `https://rekfy.satortenet.com/`
- **Categoria:** Screen Recorder / Video Recording / Productivity
- **Tagline (curta):** Free online screen recorder that saves directly to your Google Drive with training playlists.
- **Descrição curta (EN - AlternativeTo / SaaSHub):**
  > Rekfy is a free browser-based screen recorder built for technical support, IT teams, and software onboarding. Record your screen, system audio, microphone, or webcam with zero installation or watermark, upload directly from your browser to your own Google Drive (minimal `drive.file` scope), organize videos into training tracks, and share clean ad-free links with clients.
- **Descrição curta (PT-BR):**
  > Gravador de tela online gratuito para suporte técnico, TI e implantação de sistemas. Grave no navegador sem instalar nada e sem marca d'água, envie direto para o seu Google Drive (escopo mínimo `drive.file`), organize em trilhas de treinamento e compartilhe links limpos com seus clientes.
- **Plataformas:** Web Browser (Chrome, Edge, Firefox, Safari)
- **Modelo de preço:** Free (armazenamento na conta Google Drive do usuário)
- **Alternativas a vincular:** Loom, Apowersoft Free Online Screen Recorder, ScreenPal (Screencast-O-Matic), Screencastify, Canva Screen Recorder, Awesome Screenshot.
- **Tags sugeridas:** `screen-recorder`, `google-drive`, `no-watermark`, `privacy-focused`, `technical-support`, `onboarding`.

### Tic (cadastrar como alternativa a calculadoras de horas, dias úteis e escalas)
- **Nome:** Tic
- **URL:** `https://tic.satortenet.com/`
- **Categoria:** Time Tracking / Productivity / Utility Tools
- **Tagline (curta):** Free browser calculators for worked hours, business days, deadlines, team capacity, and shift schedules.
- **Descrição curta (EN):**
  > Tic is a free, no-signup suite of web calculators for worked hours with breaks, business days with holidays, project deadline planning, team capacity comparison, and shift scheduling. Runs directly in the browser with privacy by default.
- **Descrição curta (PT-BR):**
  > Conjunto gratuito e sem cadastro de calculadoras para horas trabalhadas com intervalo, dias úteis com feriados, prazos, capacidade de equipe e escalas de trabalho. Tudo roda direto no navegador.
- **Alternativas a vincular:** CalculatorSoup Time Card Calculator, Clockify Time Card Calculator, Timeanddate Date Calculator, 4Devs Calculadora de Horas.

---

## 2. Post técnico para TabNews (alto potencial de backlink e usuários reais de TI)

**Título:** `Construí um gravador de tela online que não hospeda nenhum vídeo (MediaRecorder + Google Drive drive.file)`

**Corpo sugerido (adaptar com seu tom pessoal antes de publicar):**

> Quando comecei a gravar tutoriais curtos de suporte e implantação de sistemas, sempre esbarrava nos mesmos limites: vídeo cortado em 5 minutos, limite de 25 gravações grátis, marca d'água ou ter que instalar um launcher no computador de trabalho.
>
> Além disso, hospedar vídeo por conta própria sai caro rápido e gera preocupação de privacidade para clientes corporativos.
>
> Por isso criei a **Rekfy** (`https://rekfy.satortenet.com/`), um gravador de tela online com uma decisão arquitetural simples: **nenhum vídeo passa pelos nossos servidores**.
>
> ### Como funciona por baixo dos panos
> - **Captura nativa no navegador:** `getDisplayMedia` + `MediaRecorder`, com contagem regressiva de 5 segundos após a permissão, pausa e recuperação local de rascunhos.
> - **Patch de duração WebM no cliente:** em navegadores Chromium, o `MediaRecorder` costuma gerar WebM sem metadado de duração no cabeçalho EBML; corrigimos isso direto no navegador antes do upload.
> - **Upload resumable direto browser -> Google Drive:** o cliente negocia o envio diretamente com a API do Google usando **apenas o escopo mínimo `drive.file`**, criando a estrutura `Meu Drive / Rekfy / Nome da trilha /`. Não lemos nenhum outro arquivo do usuário.
> - **Links compartilháveis opacos:** os links de cliente usam token opaco de alta entropia (armazenado apenas como hash SHA-256) e um player limpo sem anúncios.
>
> ### Trade-offs reais que aprendemos
> - Vídeos recém-enviados passam pelo processamento assíncrono do próprio Google Drive antes do streaming (30s a 2 min em clipes curtos), então exibimos o estado de processamento e um botão para download imediato.
> - Em gravações longas ou edição multipista pesada, ferramentas desktop como OBS Studio continuam sendo a melhor escolha.
>
> Se você trabalha com suporte técnico, TI ou implantação de sistemas, testa lá e me diz o que mudaria no fluxo: https://rekfy.satortenet.com/

---

## 3. Roteiro YouTube (90 segundos, gravado com o próprio Rekfy)

- **Título SEO:** `Como Gravar a Tela do PC Grátis e Salvar Direto no Google Drive (Sem Instalar Nada)`
- **Duração ideal:** 1 min 20 s a 2 min
- **Estrutura:**
  1. `00:00 - 00:12`: Dor direta ("Se você precisa mandar tutoriais rápidos de sistema sem cair em limite de 5 minutos nem instalar programa, esse é o jeito mais simples").
  2. `00:12 - 00:35`: Abrir `rekfy.satortenet.com`, clicar em **Gravar tela**, escolher aba/janela + áudio e mostrar a contagem regressiva de 5 segundos.
  3. `00:35 - 00:55`: Mostrar pausa, encerramento e revisão local com timeline/seek funcionando.
  4. `00:55 - 01:15`: Salvar na trilha dentro de `Meu Drive / Rekfy /` via Google Drive (explicando em 1 frase que usa `drive.file`, sem ler outros arquivos).
  5. `01:15 - 01:30`: Copiar o link limpo e abrir em aba anônima mostrando que o cliente assiste sem cadastro e sem anúncios.
- **Descrição SEO:**
  > Grave a tela do computador grátis direto pelo navegador (Chrome ou Edge), sem instalar programas ou extensões, sem marca d'água e salvando tudo diretamente no seu Google Drive.
  >
  > Testar grátis: https://rekfy.satortenet.com/
  > Guia completo passo a passo: https://rekfy.satortenet.com/blog/como-gravar-tela-pc-salvar-google-drive
  > Como funciona a privacidade `drive.file`: https://rekfy.satortenet.com/blog/escopo-drive-file-privacidade-google-drive
  >
  > Comparativos honestos:
  > - Alternativa ao Loom: https://rekfy.satortenet.com/blog/alternativa-ao-loom-gratis-google-drive
  > - Alternativa ao Apowersoft online: https://rekfy.satortenet.com/blog/alternativa-ao-apowersoft-gravador-de-tela-online
  > - Alternativa ao gravador do Canva: https://rekfy.satortenet.com/blog/alternativa-ao-canva-gravador-de-tela-treinamentos
- **Tags:** `gravador de tela online`, `gravar tela pc gratis`, `gravar tela google drive`, `alternativa ao loom`, `alternativa apowersoft`, `tutorial suporte tecnico`, `rekfy`

---

## 4. Google Search Console (Propriedade de Domínio `satortenet.com`)

1. Acesse `https://search.google.com/search-console`.
2. Adicione uma propriedade do tipo **Domínio** (coluna da esquerda): `satortenet.com`.
3. Copie o registro **TXT** exibido pelo Google (`google-site-verification=...`).
4. No Cloudflare Dashboard → zona `satortenet.com` → **DNS → Records → Add record**:
   - Type: `TXT`
   - Name: `@`
   - Content: cole o texto de verificação.
5. Volte ao Search Console e clique em **Verificar**.
6. Em **Sitemaps**, envie todos os 4 endereços:
   - `https://satortenet.com/sitemap.xml`
   - `https://rekfy.satortenet.com/sitemap.xml`
   - `https://tic.satortenet.com/sitemap.xml`
   - `https://sellmyfitpenpal.satortenet.com/sitemap.xml`
7. A cada 2 semanas, abra **Desempenho → Consultas**, filtre por **posição entre 11 e 40** e **impressões > 0** para identificar os termos exatos onde pequenas melhorias de título e links internos levam nossas páginas para a 1ª página.
