import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  CircleDot,
  Clock,
  Dumbbell,
  ExternalLink,
  Flag,
  Globe,
  Link2,
  LogIn,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { rekfyApi, type AuthState } from '../api/rekfyApi';
import {
  ACCOUNT_URL,
  HUB_URL,
  SATORTENET_TOOLS,
  type EcosystemIconKey,
} from '../data/ecosystem';

function EcosystemIcon({ icon }: { readonly icon: EcosystemIconKey }) {
  switch (icon) {
    case 'clock':
      return <Clock size={17} aria-hidden="true" />;
    case 'dumbbell':
      return <Dumbbell size={17} aria-hidden="true" />;
    case 'link':
      return <Link2 size={17} aria-hidden="true" />;
    case 'flag':
      return <Flag size={17} aria-hidden="true" />;
    case 'globe':
    default:
      return <Globe size={17} aria-hidden="true" />;
  }
}

interface PublicHeaderProps {
  readonly auth: AuthState;
  readonly variant?: 'dark' | 'light';
  readonly currentPath?: string;
  readonly onNavigate: (path: string) => void;
}

export function PublicHeader({
  auth,
  variant = 'dark',
  currentPath = '/',
  onNavigate,
}: PublicHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const burgerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (menuOpen) {
          setMenuOpen(false);
          triggerRef.current?.focus();
        } else if (mobileOpen) {
          setMobileOpen(false);
          burgerRef.current?.focus();
        }
      }
    };
    const onClickOutside = (event: MouseEvent) => {
      if (headerRef.current && !event.composedPath().includes(headerRef.current)) {
        setMenuOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('click', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('click', onClickOutside);
    };
  }, [menuOpen, mobileOpen]);

  const handleSectionLink = (hash: string) => {
    setMenuOpen(false);
    setMobileOpen(false);
    if (currentPath !== '/') {
      onNavigate('/');
      window.setTimeout(() => {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    const el = document.querySelector(hash);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleRouteLink = (path: string) => {
    setMenuOpen(false);
    setMobileOpen(false);
    onNavigate(path);
  };

  const isDark = variant === 'dark';

  return (
    <header
      ref={headerRef}
      className={`rk-pub-hdr ${isDark ? 'rk-pub-hdr--dark' : 'rk-pub-hdr--light'}`}
    >
      <div className="rk-pub-wrap rk-pub-hdr__in">
        <button
          type="button"
          className="rk-pub-brand"
          aria-label="rekfy. satortenet — início"
          onClick={() => handleRouteLink('/')}
        >
          <span className="rk-pub-brand__mark" aria-hidden="true" />
          <span className="rk-pub-brand__copy">
            <strong>
              rekfy<span className="rk-brand-dot">.</span>
            </strong>
            <small>satortenet</small>
          </span>
        </button>

        <nav className="rk-pub-nav" aria-label="Navegação principal">
          <button
            type="button"
            className="rk-pub-nav__link"
            onClick={() => handleSectionLink('#telas')}
          >
            Por dentro
          </button>
          <button
            type="button"
            className="rk-pub-nav__link"
            onClick={() => handleSectionLink('#simulador')}
          >
            Simulador
          </button>
          <button
            type="button"
            className="rk-pub-nav__link"
            onClick={() => handleSectionLink('#comparativo')}
          >
            Comparativo
          </button>
          <a
            href="/blog"
            className={`rk-pub-nav__link ${currentPath === '/blog' ? 'is-active' : ''}`}
            style={{ textDecoration: 'none' }}
          >
            Blog
          </a>
          <button
            type="button"
            className="rk-pub-nav__link"
            onClick={() => handleSectionLink('#duvidas')}
          >
            Dúvidas
          </button>

          <div className="rk-eco-wrap">
            <button
              ref={triggerRef}
              type="button"
              className={`rk-pub-nav__link rk-pub-nav__trigger ${menuOpen ? 'is-open' : ''}`}
              aria-expanded={menuOpen}
              aria-controls="rk-eco-menu"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <span>Ferramentas</span>
              <ChevronDown size={15} aria-hidden="true" className="rk-chev" />
            </button>

            {menuOpen && (
              <div id="rk-eco-menu" className="rk-eco-menu" role="region" aria-label="Ferramentas Satortenet">
                <div className="rk-eco-menu__head">
                  <strong>Ecossistema Satortenet</strong>
                  <span>Uma única conta para todas as ferramentas</span>
                </div>
                <div className="rk-eco-menu__list">
                  {SATORTENET_TOOLS.map((tool) =>
                    tool.comingSoon || !tool.url ? (
                      <div key={tool.id} className="rk-eco-item rk-eco-item--off">
                        <span
                          className="rk-eco-item__ico"
                          style={{ background: `${tool.accentColor}1a`, color: tool.accentColor }}
                        >
                          <EcosystemIcon icon={tool.icon} />
                        </span>
                        <span className="rk-eco-item__body">
                          <b>
                            {tool.name}
                            <em className="rk-eco-badge">Em breve</em>
                          </b>
                          <small>{tool.shortLabel}</small>
                        </span>
                      </div>
                    ) : (
                      <a
                        key={tool.id}
                        className="rk-eco-item"
                        href={tool.url}
                        rel="noopener noreferrer"
                        onClick={() => setMenuOpen(false)}
                      >
                        <span
                          className="rk-eco-item__ico"
                          style={{ background: `${tool.accentColor}1a`, color: tool.accentColor }}
                        >
                          <EcosystemIcon icon={tool.icon} />
                        </span>
                        <span className="rk-eco-item__body">
                          <b>{tool.name}</b>
                          <small>{tool.shortLabel}</small>
                        </span>
                        <ExternalLink size={14} aria-hidden="true" className="rk-eco-item__ext" />
                      </a>
                    ),
                  )}
                </div>
                <div className="rk-eco-menu__foot">
                  <a href={HUB_URL} rel="noopener noreferrer" onClick={() => setMenuOpen(false)}>
                    Explorar Hub
                  </a>
                  <a href={ACCOUNT_URL} rel="noopener noreferrer" onClick={() => setMenuOpen(false)}>
                    Minha conta Satortenet
                  </a>
                </div>
              </div>
            )}
          </div>
        </nav>

        <div className="rk-pub-hdr__actions">
          {auth.authenticated ? (
            <button
              type="button"
              className={`rk-btn ${isDark ? 'rk-btn--ghost-dark' : 'rk-btn--outline'}`}
              onClick={() => handleRouteLink('/inicio')}
            >
              <span>Meu espaço</span>
            </button>
          ) : (
            <a
              className={`rk-pub-login ${isDark ? 'rk-pub-login--dark' : ''}`}
              href={rekfyApi.loginUrl('/inicio')}
            >
              <LogIn size={15} aria-hidden="true" />
              <span>Entrar</span>
            </a>
          )}
          <button
            type="button"
            className="rk-btn rk-btn--primary rk-pub-hdr__cta"
            onClick={() => handleRouteLink('/gravar')}
          >
            <CircleDot size={15} aria-hidden="true" />
            <span>Gravar tela</span>
          </button>

          <button
            ref={burgerRef}
            type="button"
            className="rk-pub-burger"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
            aria-controls="rk-mobile-drawer"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="rk-mobile-drawer" className="rk-pub-drawer" role="dialog" aria-label="Menu de navegação">
          <div className="rk-pub-drawer__links">
            <button type="button" onClick={() => handleSectionLink('#telas')}>
              Por dentro
            </button>
            <button type="button" onClick={() => handleSectionLink('#simulador')}>
              Simulador de trilha
            </button>
            <button type="button" onClick={() => handleSectionLink('#comparativo')}>
              Comparativo
            </button>
            <a
              href="/blog"
              style={{
                color: '#f1f5f9',
                fontSize: 15,
                fontWeight: 500,
                padding: '10px 8px',
                borderRadius: 9,
                textDecoration: 'none',
                display: 'block',
              }}
            >
              Blog
            </a>
            <button type="button" onClick={() => handleSectionLink('#duvidas')}>
              Dúvidas frequentes
            </button>
          </div>

          <div className="rk-pub-drawer__section">
            <span className="rk-pub-drawer__label">Ferramentas Satortenet</span>
            <div className="rk-pub-drawer__tools">
              {SATORTENET_TOOLS.map((tool) =>
                tool.comingSoon || !tool.url ? (
                  <div key={tool.id} className="rk-eco-item rk-eco-item--off">
                    <span
                      className="rk-eco-item__ico"
                      style={{ background: `${tool.accentColor}22`, color: tool.accentColor }}
                    >
                      <EcosystemIcon icon={tool.icon} />
                    </span>
                    <span className="rk-eco-item__body">
                      <b>
                        {tool.name}
                        <em className="rk-eco-badge">Em breve</em>
                      </b>
                      <small>{tool.shortLabel}</small>
                    </span>
                  </div>
                ) : (
                  <a
                    key={tool.id}
                    className="rk-eco-item"
                    href={tool.url}
                    rel="noopener noreferrer"
                    onClick={() => setMobileOpen(false)}
                  >
                    <span
                      className="rk-eco-item__ico"
                      style={{ background: `${tool.accentColor}22`, color: tool.accentColor }}
                    >
                      <EcosystemIcon icon={tool.icon} />
                    </span>
                    <span className="rk-eco-item__body">
                      <b>{tool.name}</b>
                      <small>{tool.shortLabel}</small>
                    </span>
                    <ExternalLink size={14} aria-hidden="true" className="rk-eco-item__ext" />
                  </a>
                ),
              )}
            </div>
          </div>

          <div className="rk-pub-drawer__cta">
            <button
              type="button"
              className="rk-btn rk-btn--primary rk-btn--full"
              onClick={() => handleRouteLink('/gravar')}
            >
              <CircleDot size={15} aria-hidden="true" />
              <span>Gravar tela agora</span>
            </button>
            {auth.authenticated ? (
              <button
                type="button"
                className="rk-btn rk-btn--ghost-dark rk-btn--full"
                onClick={() => handleRouteLink('/inicio')}
              >
                Abrir meu espaço
              </button>
            ) : (
              <a className="rk-btn rk-btn--ghost-dark rk-btn--full" href={rekfyApi.loginUrl('/inicio')}>
                <LogIn size={15} aria-hidden="true" />
                <span>Entrar na Satortenet</span>
              </a>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

interface PublicFooterProps {
  readonly onNavigate: (path: string) => void;
}

export function PublicFooter({ onNavigate }: PublicFooterProps) {
  const goToSection = (hash: string) => {
    if (window.location.pathname !== '/') {
      onNavigate('/');
      window.setTimeout(() => {
        document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer className="rk-pub-ftr">
      <div className="rk-pub-wrap">
        <div className="rk-pub-ftr__grid">
          <div className="rk-pub-ftr__brand-col">
            <button
              type="button"
              className="rk-pub-brand"
              aria-label="rekfy. satortenet — início"
              onClick={() => onNavigate('/')}
            >
              <span className="rk-pub-brand__mark" aria-hidden="true" />
              <span className="rk-pub-brand__copy">
                <strong>
                  rekfy<span className="rk-brand-dot">.</span>
                </strong>
                <small>satortenet</small>
              </span>
            </button>
            <p className="rk-pub-ftr__about">
              Gravador de tela online para suporte técnico, implantação de sistemas e treinamento de
              clientes. Seus vídeos permanecem sob seu controle no Google Drive.
            </p>
            <div className="rk-pub-ftr__pill">
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Escopo mínimo drive.file · Zero vídeos nos nossos servidores</span>
            </div>
          </div>

          <div className="rk-pub-ftr__col">
            <h3>Rekfy</h3>
            <ul>
              <li>
                <button type="button" onClick={() => onNavigate('/gravar')}>
                  Gravar tela
                </button>
              </li>
              <li>
                <button type="button" onClick={() => goToSection('#telas')}>
                  Por dentro
                </button>
              </li>
              <li>
                <button type="button" onClick={() => goToSection('#simulador')}>
                  Simulador de trilha
                </button>
              </li>
              <li>
                <button type="button" onClick={() => goToSection('#comparativo')}>
                  Comparativo
                </button>
              </li>
              <li>
                <button type="button" onClick={() => goToSection('#duvidas')}>
                  Perguntas frequentes
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/inicio')}>
                  Meu espaço
                </button>
              </li>
            </ul>
          </div>

          <div className="rk-pub-ftr__col">
            <h3>Ferramentas Satortenet</h3>
            <ul>
              <li>
                <a href={HUB_URL} rel="noopener noreferrer">
                  Hub Satortenet
                </a>
              </li>
              <li>
                <a href="https://tic.satortenet.com" rel="noopener noreferrer">
                  Tic · Tempo e equipes
                </a>
              </li>
              <li>
                <a href="https://sellmyfitpenpal.satortenet.com" rel="noopener noreferrer">
                  MyFitPenPal · Rotina e saúde
                </a>
              </li>
              <li>
                <a href={ACCOUNT_URL} rel="noopener noreferrer">
                  Minha conta Satortenet
                </a>
              </li>
              <li>
                <span className="rk-pub-ftr__soon">Linka · em breve</span>
              </li>
              <li>
                <span className="rk-pub-ftr__soon">Festi · em breve</span>
              </li>
            </ul>
          </div>

          <div className="rk-pub-ftr__col">
            <h3>Conteúdo e legal</h3>
            <ul>
              <li>
                <a href="/blog">Blog Rekfy</a>
              </li>
              <li>
                <a href="/privacidade">Política de Privacidade</a>
              </li>
              <li>
                <a href="/termos">Termos de Uso</a>
              </li>
              <li>
                <a href={`${HUB_URL}/sobre`} rel="noopener noreferrer">
                  Sobre a Satortenet
                </a>
              </li>
              <li>
                <a href={`${HUB_URL}/contato`} rel="noopener noreferrer">
                  Contato
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="rk-pub-ftr__bottom">
          <span>satortenet.com · Ecossistema Rekfy</span>
          <p>
            A Rekfy não hospeda arquivos de vídeo. O armazenamento e as permissões seguem o Google
            Drive do proprietário, sem vínculo ou endosso do Google LLC.
          </p>
        </div>
      </div>
    </footer>
  );
}
