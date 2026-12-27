import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Check,
  CircleDot,
  Clock,
  Dumbbell,
  ExternalLink,
  Globe,
  HardDrive,
  LifeBuoy,
  LogIn,
  Monitor,
  Play,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import { TrailSimulator } from '../components/TrailSimulator';
import { ACCOUNT_URL, HUB_URL } from '../data/ecosystem';
import { useScrollReveal } from '../utils/useScrollReveal';

interface ScreenShot {
  readonly id: 'gravador' | 'trilhas' | 'player' | 'espaco';
  readonly num: string;
  readonly tabLabel: string;
  readonly title: string;
  readonly caption: string;
  readonly alt: string;
  readonly avif: string;
  readonly webp: string;
  readonly stageLabel: string;
}

const DEFAULT_SCREEN: ScreenShot = {
  id: 'gravador',
  num: '01',
  tabLabel: 'Gravador',
  title: 'Estúdio do gravador',
  caption: 'Controles de microfone, áudio da fonte, webcam circular e contagem regressiva de 5 segundos.',
  alt: 'Tela real do gravador online da Rekfy com seletor de captura, microfone, áudio do sistema e webcam circular',
  avif: '/screens/gravador.avif',
  webp: '/screens/gravador.webp',
  stageLabel: 'Estúdio · /gravar',
};

const REAL_SCREENS: readonly ScreenShot[] = [
  DEFAULT_SCREEN,
  {
    id: 'trilhas',
    num: '02',
    tabLabel: 'Trilhas',
    title: 'Trilhas no Google Drive',
    caption: 'Cada trilha espelha uma subpasta real em Meu Drive / Rekfy com status privada ou publicada.',
    alt: 'Tela real de Minhas trilhas da Rekfy exibindo pastas organizadas com status de publicação',
    avif: '/screens/trilhas.avif',
    webp: '/screens/trilhas.webp',
    stageLabel: 'Organização · /trilhas',
  },
  {
    id: 'player',
    num: '03',
    tabLabel: 'Player limpo',
    title: 'Visão do cliente',
    caption: 'Player amplo 16:9 com lista lateral limpa, índice, duração e zero anúncios ou distrações.',
    alt: 'Tela real do player de trilha da Rekfy com vídeo amplo e lista lateral de aulas',
    avif: '/screens/player.avif',
    webp: '/screens/player.webp',
    stageLabel: 'Espectador · /t/:token',
  },
  {
    id: 'espaco',
    num: '04',
    tabLabel: 'Painel',
    title: 'Espaço de trabalho',
    caption: 'Acesso rápido às últimas gravações, trilhas publicadas e atalho direto para nova captura.',
    alt: 'Tela real do painel inicial da Rekfy mostrando trilhas e últimas gravações registradas',
    avif: '/screens/espaco.avif',
    webp: '/screens/espaco.webp',
    stageLabel: 'Workspace · /inicio',
  },
] as const;

const FAQ_ITEMS: readonly { readonly num: string; readonly q: string; readonly a: string }[] = [
  {
    num: '01.',
    q: 'Os meus vídeos ficam armazenados nos servidores da Rekfy?',
    a: 'Não. O envio acontece diretamente do seu navegador para o seu Google Drive, dentro da pasta Meu Drive / Rekfy. Nenhum arquivo de vídeo é armazenado, proxied ou reencodado pelos nossos servidores.',
  },
  {
    num: '02.',
    q: 'O que significa o escopo mínimo drive.file do Google?',
    a: 'Com o escopo drive.file, a Rekfy só consegue enxergar e gerenciar pastas e vídeos criados por ela mesma. Ela nunca lê seus documentos, planilhas, e-mails ou fotos pessoais do Google Drive.',
  },
  {
    num: '03.',
    q: 'Por que um vídeo recém-enviado pode levar alguns instantes para tocar?',
    a: 'Logo após o upload terminar, o próprio Google Drive coloca o arquivo na fila de processamento assíncrono para streaming (em clipes curtos costuma levar de 30 segundos a 2 minutos). Enquanto isso, o botão de baixar ou abrir no Drive já funciona.',
  },
  {
    num: '04.',
    q: 'Meu cliente precisa criar conta para assistir aos treinamentos?',
    a: 'Não. Quando você publica com "Qualquer pessoa com o link", o cliente assiste direto no player limpo e sem anúncios. Criar conta Satortenet é opcional para quem deseja salvar treinamentos e montar playlists pessoais.',
  },
  {
    num: '05.',
    q: 'Preciso instalar algum programa ou extensão no navegador?',
    a: 'Não. A gravação usa as APIs nativas de captura do navegador, com contagem regressiva de 5 segundos após a permissão, pausa, retomada e recuperação local de rascunhos em caso de queda acidental.',
  },
  {
    num: '06.',
    q: 'E se o espaço do meu Google Drive estiver quase cheio?',
    a: 'Antes do envio, a Rekfy consulta a cota disponível do seu Google Drive e bloqueia ou alerta quando o vídeo é maior que o espaço livre. Você sempre pode baixar a gravação localmente sem precisar criar conta.',
  },
  {
    num: '07.',
    q: 'Como funcionam a revogação e a segurança dos links compartilhados?',
    a: 'Cada link compartilhável usa um token opaco de 256 bits (armazenado apenas como hash SHA-256), cabeçalho Referrer-Policy: no-referrer e desativação imediata. Vídeos movidos para fora de uma trilha saem automaticamente do link antigo.',
  },
] as const;

interface LandingViewProps {
  readonly onNavigate: (path: string) => void;
}

export function LandingView({ onNavigate }: LandingViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [heroScreenId, setHeroScreenId] = useState<ScreenShot['id']>('gravador');
  const [lightboxShot, setLightboxShot] = useState<ScreenShot | null>(null);
  const closeLightboxRef = useRef<HTMLButtonElement | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  useScrollReveal(rootRef);

  const activeHeroShot = REAL_SCREENS.find((s) => s.id === heroScreenId) ?? DEFAULT_SCREEN;

  useEffect(() => {
    if (!lightboxShot) return;
    closeLightboxRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxShot(null);
        lastTriggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxShot]);

  const scrollToId = (selector: string) => {
    document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div ref={rootRef} className="rk-ld">
      {/* 01. HERO ESTÚDIO TECH */}
      <section id="topo" className="rk-ld-hero">
        <div className="rk-ld-hero__beam" aria-hidden="true" />
        <div className="rk-ld-hero__glow" aria-hidden="true" />

        <div className="rk-pub-wrap rk-ld-hero__grid">
          <div className="rk-ld-hero__copy">
            <p className="rk-ld-kicker">
              <span className="rk-ld-kicker__dot" aria-hidden="true" />
              <span>Gravador online · Sem instalação · Google Drive</span>
            </p>

            <h1 className="rk-ld-h1">
              <span className="rk-ld-h1__light">Explique uma vez.</span>{' '}
              <span className="rk-ld-h1__accent">Compartilhe sempre.</span>
            </h1>

            <p className="rk-ld-lead">
              Grave sua tela direto no navegador, organize treinamentos em trilhas e envie um único
              link limpo para seus clientes. Seus vídeos ficam exclusivamente no seu Google Drive.
            </p>

            <div className="rk-ld-hero__actions">
              <button
                type="button"
                className="rk-btn rk-btn--primary rk-btn--hero"
                onClick={() => onNavigate('/gravar')}
              >
                <CircleDot size={19} aria-hidden="true" />
                <span>Começar a gravar agora</span>
                <ArrowRight size={19} aria-hidden="true" />
              </button>

              <div className="rk-ld-hero__secondary">
                <button
                  type="button"
                  className="rk-btn rk-btn--ghost-dark"
                  onClick={() => onNavigate('/inicio')}
                >
                  <span>Abrir meu espaço</span>
                </button>
                <button
                  type="button"
                  className="rk-ld-textlink"
                  onClick={() => scrollToId('#simulador')}
                >
                  <span>Simular trilha e espaço no Drive</span>
                  <ArrowDown size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <ul className="rk-ld-hero__meta" aria-label="Características principais">
              <li>Contagem regressiva de 5s</li>
              <li>Download local sem cadastro</li>
              <li>Escopo mínimo drive.file</li>
              <li>Zero anúncios no player</li>
            </ul>
          </div>

          <div className="rk-ld-hero__visual">
            <div className="rk-stage-frame">
              <div className="rk-stage-frame__bar">
                <div className="rk-stage-frame__dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="rk-stage-frame__label">{activeHeroShot.stageLabel}</span>
                <span className="rk-stage-frame__rec">
                  <i aria-hidden="true" />
                  REC · 1080p
                </span>
              </div>

              <div className="rk-stage-frame__screen">
                <picture key={activeHeroShot.id} className="rk-stage-picture">
                  <source type="image/avif" srcSet={activeHeroShot.avif} />
                  <img
                    src={activeHeroShot.webp}
                    alt={activeHeroShot.alt}
                    width={1280}
                    height={800}
                    fetchPriority="high"
                  />
                </picture>
              </div>
            </div>

            <div className="rk-stage-tabs" role="tablist" aria-label="Alternar tela real da Rekfy">
              {REAL_SCREENS.map((shot) => {
                const isActive = shot.id === heroScreenId;
                return (
                  <button
                    key={shot.id}
                    type="button"
                    role="tab"
                    className={`rk-stage-tab ${isActive ? 'is-active' : ''}`}
                    aria-selected={isActive}
                    onClick={() => setHeroScreenId(shot.id)}
                  >
                    {shot.tabLabel}
                  </button>
                );
              })}
            </div>

            <p className="rk-stage-caption">{activeHeroShot.caption}</p>
          </div>
        </div>
      </section>

      {/* 02. MARQUEE + DECLARAÇÃO */}
      <div className="rk-marquee" aria-hidden="true">
        <div className="rk-marquee__track">
          <span>GRAVAÇÃO DIRETO NO NAVEGADOR</span><b>·</b>
          <span>100% NO SEU GOOGLE DRIVE</span><b>·</b>
          <span>CONTAGEM REGRESSIVA DE 5S</span><b>·</b>
          <span>ESCOPO MÍNIMO DRIVE.FILE</span><b>·</b>
          <span>PLAYER LIMPO SEM ANÚNCIOS</span><b>·</b>
          <span>TRILHAS ORGANIZADAS</span><b>·</b>
          <span>GRAVAÇÃO DIRETO NO NAVEGADOR</span><b>·</b>
          <span>100% NO SEU GOOGLE DRIVE</span><b>·</b>
          <span>CONTAGEM REGRESSIVA DE 5S</span><b>·</b>
          <span>ESCOPO MÍNIMO DRIVE.FILE</span><b>·</b>
          <span>PLAYER LIMPO SEM ANÚNCIOS</span><b>·</b>
          <span>TRILHAS ORGANIZADAS</span><b>·</b>
        </div>
      </div>

      <section className="rk-statement">
        <div className="rk-pub-wrap rk-statement__in">
          <h2>Feita para quem explica sistemas todo dia.</h2>
          <p>
            Pare de repetir a mesma chamada de suporte ou perder vídeos em conversas antigas. Grave
            com clareza, organize em pastas reais do seu Google Drive e compartilhe um único link.
          </p>
        </div>
      </section>

      {/* 03. GALERIA DE TELAS REAIS */}
      <section id="telas" className="rk-ld-sec rk-ld-sec--gallery">
        <div className="rk-pub-wrap rk-ld-head rk-ld-head--center rk-reveal">
          <span className="rk-eyebrow rk-eyebrow--dark">Interface real</span>
          <h2>
            <span className="rk-ld-t-light">Por dentro da Rekfy...</span>{' '}
            <span className="rk-ld-t-accent">em telas reais</span>
          </h2>
          <p>
            Capturas diretas da aplicação em execução, sem ilustrações genéricas. Clique em qualquer
            tela para ampliar.
          </p>
        </div>

        <div className="rk-gallery-wrap">
          <div className="rk-gallery-fade rk-gallery-fade--l" aria-hidden="true" />
          <div className="rk-gallery-fade rk-gallery-fade--r" aria-hidden="true" />
          <div className="rk-gallery" tabIndex={0} aria-label="Galeria de telas reais da Rekfy">
            {REAL_SCREENS.map((shot) => (
              <figure key={shot.id} className="rk-shot">
                <button
                  type="button"
                  className="rk-shot__btn"
                  onClick={(e) => {
                    lastTriggerRef.current = e.currentTarget;
                    setLightboxShot(shot);
                  }}
                  aria-label={`Ampliar tela ${shot.title}`}
                >
                  <picture>
                    <source type="image/avif" srcSet={shot.avif} />
                    <img
                      src={shot.webp}
                      alt={shot.alt}
                      width={1280}
                      height={800}
                      loading="lazy"
                    />
                  </picture>
                </button>
                <figcaption>
                  <span className="rk-shot__num">{shot.num}</span>
                  <div>
                    <strong>{shot.title}</strong>
                    <small>{shot.caption}</small>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 04. SIMULADOR INTERATIVO DE TRILHA & DRIVE */}
      <section id="simulador" className="rk-ld-sec rk-ld-sec--sim">
        <div className="rk-pub-wrap">
          <div className="rk-ld-head rk-ld-head--center rk-reveal">
            <span className="rk-eyebrow rk-eyebrow--dark">Planejamento rápido</span>
            <h2>
              <span className="rk-ld-t-light">Simule sua trilha</span>{' '}
              <span className="rk-ld-t-accent">e o espaço no Drive</span>
            </h2>
            <p>
              Escolha um roteiro real de suporte ou implantação, ajuste a duração das aulas e veja
              na hora o tamanho estimado e a árvore de pastas no Google Drive.
            </p>
          </div>

          <div className="rk-reveal">
            <TrailSimulator onStartRecording={() => onNavigate('/gravar')} />
          </div>
        </div>
      </section>

      {/* 05. COMPARATIVO VS */}
      <section id="comparativo" className="rk-ld-sec rk-ld-sec--vs">
        <div className="rk-pub-wrap rk-vs rk-reveal">
          <div className="rk-vs__col rk-vs__col--old">
            <h3>Suporte repetitivo ou planos por assento</h3>
            <ul className="rk-hair-list">
              <li>
                <span className="rk-x-mk" aria-hidden="true">×</span>
                <span>Reuniões repetidas para explicar o mesmo cadastro ou rotina</span>
              </li>
              <li>
                <span className="rk-x-mk" aria-hidden="true">×</span>
                <span>Vídeos perdidos em grupos de WhatsApp e e-mails antigos</span>
              </li>
              <li>
                <span className="rk-x-mk" aria-hidden="true">×</span>
                <span>Mensalidades altas por usuário só para hospedar treinamentos curtos</span>
              </li>
              <li>
                <span className="rk-x-mk" aria-hidden="true">×</span>
                <span>Arquivos presos na nuvem de terceiros sem controle direto</span>
              </li>
            </ul>
          </div>

          <div className="rk-vs__badge" aria-hidden="true">VS</div>

          <div className="rk-vs__col rk-vs__col--new">
            <h3 className="rk-ld-t-accent">Rekfy + seu Google Drive</h3>
            <ul className="rk-hair-list">
              <li>
                <span className="rk-chk" aria-hidden="true"><Check size={14} /></span>
                <span>Grava direto no navegador sem instalar programas ou extensões</span>
              </li>
              <li>
                <span className="rk-chk" aria-hidden="true"><Check size={14} /></span>
                <span>Organiza automaticamente em pastas reais de Meu Drive / Rekfy</span>
              </li>
              <li>
                <span className="rk-chk" aria-hidden="true"><Check size={14} /></span>
                <span>Player limpo, rápido e sem anúncios para o seu cliente</span>
              </li>
              <li>
                <span className="rk-chk" aria-hidden="true"><Check size={14} /></span>
                <span>Espectador assiste sem cadastro quando houver permissão</span>
              </li>
              <li>
                <span className="rk-chk" aria-hidden="true"><Check size={14} /></span>
                <span>Revogação instantânea de link e proteção contra vazamento de referrer</span>
              </li>
              <li>
                <span className="rk-chk" aria-hidden="true"><Check size={14} /></span>
                <span>Integrada à sua conta única Satortenet</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 06. 4 PILARES */}
      <section className="rk-ld-sec rk-ld-sec--pillars">
        <div className="rk-pub-wrap">
          <div className="rk-ld-head rk-reveal">
            <span className="rk-eyebrow rk-eyebrow--dark">Confiabilidade prática</span>
            <h2>
              <span className="rk-ld-t-light">4 certezas no seu fluxo</span>
              <br />
              <span className="rk-ld-t-accent">de suporte e treinamento</span>
            </h2>
          </div>

          <div className="rk-pillars rk-reveal">
            <article className="rk-pillar">
              <div className="rk-pillar__ico" aria-hidden="true">
                <Monitor size={22} />
              </div>
              <h3>Sem instalação</h3>
              <p>
                Abra o navegador, escolha tela, janela ou aba com áudio e comece a gravar em
                segundos — sem extensões pesadas.
              </p>
            </article>

            <article className="rk-pillar">
              <div className="rk-pillar__ico" aria-hidden="true">
                <HardDrive size={22} />
              </div>
              <h3>100% no seu Drive</h3>
              <p>
                Envio direto do navegador para o Google Drive com escopo mínimo{' '}
                <code>drive.file</code> e leitura transparente da sua cota livre.
              </p>
            </article>

            <article className="rk-pillar">
              <div className="rk-pillar__ico" aria-hidden="true">
                <Play size={22} />
              </div>
              <h3>Player limpo e honesto</h3>
              <p>
                Sem anúncios, sem poluição visual e com controles claros de recarga e abertura
                direta no Drive quando necessário.
              </p>
            </article>

            <article className="rk-pillar">
              <div className="rk-pillar__ico" aria-hidden="true">
                <Timer size={22} />
              </div>
              <h3>Feito para gravações reais</h3>
              <p>
                Contagem regressiva de 5 segundos após a permissão, pausa, retomada, ajuste de
                duração WebM e recuperação de rascunhos locais.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 07. VITRINE ECOSSISTEMA SATORTENET */}
      <section id="ecossistema" className="rk-ld-sec rk-ld-sec--eco">
        <div className="rk-pub-wrap">
          <div className="rk-ld-head rk-ld-head--center rk-reveal">
            <span className="rk-eyebrow rk-eyebrow--teal">Ecossistema Satortenet</span>
            <h2>
              <span className="rk-ld-t-light">Conheça outras ferramentas</span>{' '}
              <span className="rk-ld-t-teal">da Satortenet</span>
            </h2>
            <p>
              Uma única conta gratuita conecta utilitários leves, rápidos e pensados para o dia a
              dia de equipes e pessoas reais.
            </p>
          </div>

          <div className="rk-eco-grid rk-reveal">
            <a
              className="rk-eco-card"
              href="https://tic.satortenet.com"
              rel="noopener noreferrer"
            >
              <span className="rk-eco-card__ico" style={{ background: '#2F5BEA22', color: '#6ea8ff' }}>
                <Clock size={22} aria-hidden="true" />
              </span>
              <strong>Tic</strong>
              <p>
                Calcule horas trabalhadas, dias úteis, prazos de projeto, capacidade da equipe e
                escalas de trabalho sem planilhas.
              </p>
              <span className="rk-eco-card__cta">
                <span>Abrir Tic</span>
                <ExternalLink size={14} aria-hidden="true" />
              </span>
            </a>

            <a
              className="rk-eco-card"
              href="https://sellmyfitpenpal.satortenet.com"
              rel="noopener noreferrer"
            >
              <span className="rk-eco-card__ico" style={{ background: '#2859D622', color: '#93c5fd' }}>
                <Dumbbell size={22} aria-hidden="true" />
              </span>
              <strong>MyFitPenPal</strong>
              <p>
                Organize alimentação brasileira com tabelas TACO/TBCA, receitas pessoais, lembretes,
                medidas e treinos em ambiente privado.
              </p>
              <span className="rk-eco-card__cta">
                <span>Conhecer MyFitPenPal</span>
                <ExternalLink size={14} aria-hidden="true" />
              </span>
            </a>

            <a className="rk-eco-card" href={HUB_URL} rel="noopener noreferrer">
              <span className="rk-eco-card__ico" style={{ background: '#08796828', color: '#5eead4' }}>
                <Globe size={22} aria-hidden="true" />
              </span>
              <strong>Hub Satortenet</strong>
              <p>
                Acompanhe todas as ferramentas ativas e os próximos lançamentos do ecossistema, como
                Linka e Festi.
              </p>
              <span className="rk-eco-card__cta">
                <span>Explorar Hub</span>
                <ExternalLink size={14} aria-hidden="true" />
              </span>
            </a>
          </div>
        </div>
      </section>

      {/* 08. FAQ NUMERADO */}
      <section id="duvidas" className="rk-ld-sec rk-ld-sec--faq">
        <div className="rk-pub-wrap rk-faq-grid">
          <aside className="rk-faq-aside rk-reveal">
            <h2>
              <span className="rk-ld-t-accent">Perguntas</span>
              <br />
              <span className="rk-ld-t-light">Frequentes</span>
            </h2>
            <p>
              Respostas diretas sobre privacidade, Google Drive, processamento de vídeo e acesso dos
              seus clientes.
            </p>

            <a className="rk-support-card" href={ACCOUNT_URL} rel="noopener noreferrer">
              <span className="rk-support-card__ico" aria-hidden="true">
                <LogIn size={19} />
              </span>
              <span>
                <strong>MINHA CONTA SATORTENET</strong>
                <small>account.satortenet.com</small>
              </span>
            </a>

            <a
              className="rk-support-card"
              href={`${HUB_URL}/contato`}
              rel="noopener noreferrer"
            >
              <span className="rk-support-card__ico" aria-hidden="true">
                <LifeBuoy size={19} />
              </span>
              <span>
                <strong>ATENDIMENTO E SUPORTE</strong>
                <small>satortenet.com/contato</small>
              </span>
            </a>

            <div className="rk-faq-trust">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Marca e domínio verificados no Google OAuth.</span>
            </div>
          </aside>

          <div className="rk-faq-list rk-reveal">
            {FAQ_ITEMS.map((item, idx) => (
              <details key={item.num} open={idx === 0}>
                <summary>
                  <span className="rk-faq-num">{item.num}</span>
                  <span>{item.q}</span>
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* LIGHTBOX DE AMPLIAÇÃO DAS TELAS REAIS */}
      {lightboxShot && (
        <div
          className="rk-lightbox"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rk-lightbox-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxShot(null);
              lastTriggerRef.current?.focus();
            }
          }}
        >
          <div className="rk-lightbox__panel">
            <div className="rk-lightbox__head">
              <div>
                <h2 id="rk-lightbox-title">{lightboxShot.title}</h2>
                <p>{lightboxShot.caption}</p>
              </div>
              <button
                ref={closeLightboxRef}
                type="button"
                className="rk-lightbox__close"
                aria-label="Fechar ampliação"
                onClick={() => {
                  setLightboxShot(null);
                  lastTriggerRef.current?.focus();
                }}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="rk-lightbox__media">
              <picture>
                <source type="image/avif" srcSet={lightboxShot.avif} />
                <img src={lightboxShot.webp} alt={lightboxShot.alt} width={1280} height={800} />
              </picture>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
