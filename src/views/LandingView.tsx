import { useEffect, useRef, useState } from 'react';
import {
  CircleDot,
  Clock,
  Dumbbell,
  ExternalLink,
  FolderOpen,
  Globe,
  HardDrive,
  LifeBuoy,
  LogIn,
  Maximize2,
  Monitor,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TrailSimulator } from '../components/TrailSimulator';
import { ACCOUNT_URL, HUB_URL } from '../data/ecosystem';
import { useScrollReveal } from '../utils/useScrollReveal';

interface ScreenShot {
  readonly id: 'gravador' | 'trilhas' | 'player' | 'espaco';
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

  const openLightbox = (shot: ScreenShot, trigger: HTMLButtonElement) => {
    lastTriggerRef.current = trigger;
    setLightboxShot(shot);
  };

  return (
    <div ref={rootRef} className="rk-ld">
      {/* 01. HERO PRODUTO */}
      <section id="topo" className="rk-ld-hero">
        <div className="rk-pub-wrap">
          <div className="rk-ld-hero__head">
            <p className="rk-ld-kicker">
              <span className="rk-ld-kicker__dot" aria-hidden="true" />
              <span>Gravador de tela · Google Drive</span>
            </p>

            <h1 className="rk-ld-h1">
              Grave sua tela no navegador. Salve direto no Google Drive
              <span className="rk-brand-dot">.</span>
            </h1>

            <p className="rk-ld-lead">
              Organize tutoriais e treinamentos em trilhas e compartilhe um link limpo, sem
              instalar extensões e sem enviar vídeos para servidores de terceiros.
            </p>

            <div className="rk-ld-hero__actions">
              <button
                type="button"
                className="rk-btn rk-btn--primary rk-btn--hero"
                onClick={() => onNavigate('/gravar')}
              >
                <CircleDot size={17} aria-hidden="true" />
                <span>Gravar tela</span>
              </button>

              <button
                type="button"
                className="rk-btn rk-btn--ghost-dark rk-btn--hero"
                onClick={() => onNavigate('/inicio')}
              >
                <span>Abrir meu espaço</span>
              </button>
            </div>

            <ul className="rk-ld-hero__meta" aria-label="Características principais">
              <li>Sem instalação</li>
              <li>Escopo mínimo drive.file</li>
              <li>Download local sem cadastro</li>
              <li>Player sem anúncios</li>
            </ul>
          </div>

          <div id="interface" className="rk-ld-hero__visual">
            <div className="rk-stage-frame">
              <div className="rk-stage-frame__bar">
                <div className="rk-stage-frame__dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="rk-stage-frame__label">{activeHeroShot.stageLabel}</span>
                <button
                  type="button"
                  className="rk-stage-frame__expand"
                  onClick={(e) => openLightbox(activeHeroShot, e.currentTarget)}
                  aria-label={`Ampliar tela ${activeHeroShot.title}`}
                >
                  <Maximize2 size={13} aria-hidden="true" />
                  <span>Ampliar</span>
                </button>
              </div>

              <button
                type="button"
                className="rk-stage-frame__trigger"
                onClick={(e) => openLightbox(activeHeroShot, e.currentTarget)}
                aria-label={`Abrir visualização ampliada de ${activeHeroShot.title}`}
              >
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
              </button>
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

      {/* 02. COMO FUNCIONA */}
      <section id="como-funciona" className="rk-ld-sec rk-ld-sec--features">
        <div className="rk-pub-wrap">
          <div className="rk-ld-head rk-reveal">
            <span className="rk-eyebrow rk-eyebrow--teal">Como funciona</span>
            <h2>Direto ao ponto, do jeito que a rotina pede.</h2>
          </div>

          <div className="rk-features rk-reveal">
            <article className="rk-feature">
              <div className="rk-feature__top">
                <span className="rk-feature__num">01</span>
                <Monitor size={18} aria-hidden="true" />
              </div>
              <h3>Captura no navegador</h3>
              <p>
                Escolha tela, janela ou aba com microfone, áudio da fonte e webcam opcional, com
                contagem regressiva de 5 segundos e recuperação local.
              </p>
            </article>

            <article className="rk-feature">
              <div className="rk-feature__top">
                <span className="rk-feature__num">02</span>
                <HardDrive size={18} aria-hidden="true" />
              </div>
              <h3>Custódia no seu Drive</h3>
              <p>
                Upload direto do navegador para <code>Meu Drive / Rekfy</code> com escopo mínimo{' '}
                <code>drive.file</code> e consulta da cota disponível antes do envio.
              </p>
            </article>

            <article className="rk-feature">
              <div className="rk-feature__top">
                <span className="rk-feature__num">03</span>
                <FolderOpen size={18} aria-hidden="true" />
              </div>
              <h3>Trilhas em pastas reais</h3>
              <p>
                Cada trilha espelha uma pasta no Drive, mantendo aulas em ordem com publicação
                controlada e revogação imediata de links.
              </p>
            </article>

            <article className="rk-feature">
              <div className="rk-feature__top">
                <span className="rk-feature__num">04</span>
                <Play size={18} aria-hidden="true" />
              </div>
              <h3>Player sem distrações</h3>
              <p>
                Seu cliente assiste em 16:9 com lista lateral de aulas, sem anúncios e sem precisar
                criar conta quando o link estiver liberado.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 03. SIMULADOR INTERATIVO DE TRILHA & DRIVE */}
      <section id="simulador" className="rk-ld-sec rk-ld-sec--sim">
        <div className="rk-pub-wrap">
          <div className="rk-ld-head rk-reveal">
            <span className="rk-eyebrow rk-eyebrow--dark">Planejamento</span>
            <h2>Estime o espaço da trilha no Google Drive</h2>
            <p>
              Escolha um roteiro de exemplo, ajuste a duração das aulas e visualize a estrutura de
              pastas.
            </p>
          </div>

          <div className="rk-reveal">
            <TrailSimulator onStartRecording={() => onNavigate('/gravar')} />
          </div>
        </div>
      </section>

      {/* 04. DÚVIDAS FREQUENTES */}
      <section id="duvidas" className="rk-ld-sec rk-ld-sec--faq">
        <div className="rk-pub-wrap rk-faq-grid">
          <aside className="rk-faq-aside rk-reveal">
            <h2>Dúvidas frequentes</h2>
            <p>
              Respostas diretas sobre privacidade, Google Drive, processamento de vídeo e acesso dos
              seus clientes.
            </p>

            <a className="rk-support-card" href={ACCOUNT_URL} rel="noopener noreferrer">
              <span className="rk-support-card__ico" aria-hidden="true">
                <LogIn size={17} />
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
                <LifeBuoy size={17} />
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

      {/* 05. ECOSSISTEMA SATORTENET */}
      <section id="ecossistema" className="rk-ld-sec rk-ld-sec--eco-strip">
        <div className="rk-pub-wrap">
          <div className="rk-eco-head rk-reveal">
            <span className="rk-eyebrow rk-eyebrow--teal">Ecossistema Satortenet</span>
            <p>Outras ferramentas leves conectadas pela mesma conta.</p>
          </div>

          <div className="rk-eco-strip rk-reveal">
            <a
              className="rk-eco-link"
              href="https://tic.satortenet.com"
              rel="noopener noreferrer"
            >
              <span className="rk-eco-link__ico" style={{ background: '#2F5BEA22', color: '#6ea8ff' }}>
                <Clock size={18} aria-hidden="true" />
              </span>
              <span className="rk-eco-link__body">
                <strong>Tic</strong>
                <small>Horas, dias úteis, prazos e escalas.</small>
              </span>
              <ExternalLink size={14} aria-hidden="true" className="rk-eco-link__ext" />
            </a>

            <a
              className="rk-eco-link"
              href="https://sellmyfitpenpal.satortenet.com"
              rel="noopener noreferrer"
            >
              <span className="rk-eco-link__ico" style={{ background: '#2859D622', color: '#93c5fd' }}>
                <Dumbbell size={18} aria-hidden="true" />
              </span>
              <span className="rk-eco-link__body">
                <strong>MyFitPenPal</strong>
                <small>Alimentação TACO/TBCA, medidas e treinos.</small>
              </span>
              <ExternalLink size={14} aria-hidden="true" className="rk-eco-link__ext" />
            </a>

            <a className="rk-eco-link" href={HUB_URL} rel="noopener noreferrer">
              <span className="rk-eco-link__ico" style={{ background: '#08796828', color: '#5eead4' }}>
                <Globe size={18} aria-hidden="true" />
              </span>
              <span className="rk-eco-link__body">
                <strong>Hub Satortenet</strong>
                <small>Todas as ferramentas em um só lugar.</small>
              </span>
              <ExternalLink size={14} aria-hidden="true" className="rk-eco-link__ext" />
            </a>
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
