import type { ReactNode } from 'react';
import {
  Bookmark,
  CircleDot,
  Film,
  FolderOpen,
  House,
  LogIn,
  Settings,
} from 'lucide-react';
import { rekfyApi, type AuthState } from '../api/rekfyApi';

export interface BrandProps {
  readonly onNavigate: (path: string) => void;
}

export function Brand({ onNavigate }: BrandProps) {
  return (
    <button
      type="button"
      className="rk-brand-btn"
      aria-label="Rekfy, início"
      onClick={() => onNavigate('/')}
    >
      <span className="rk-brand-mark" aria-hidden="true" />
      <span>
        rekfy<span className="rk-brand-dot">.</span>
      </span>
    </button>
  );
}

interface PublicLayoutProps {
  readonly auth: AuthState;
  readonly onNavigate: (path: string) => void;
  readonly children: ReactNode;
}

export function PublicLayout({ auth, onNavigate, children }: PublicLayoutProps) {
  return (
    <div className="rk-shell">
      <header className="rk-header">
        <Brand onNavigate={onNavigate} />
        <div className="rk-row">
          {auth.authenticated ? (
            <button
              type="button"
              className="rk-btn rk-btn--outline"
              onClick={() => onNavigate('/inicio')}
            >
              <span>Meu espaço</span>
            </button>
          ) : (
            <a className="rk-btn rk-btn--outline" href={rekfyApi.loginUrl('/inicio')}>
              <LogIn size={15} aria-hidden="true" />
              <span>Entrar</span>
            </a>
          )}
          <button
            type="button"
            className="rk-btn rk-btn--primary"
            onClick={() => onNavigate('/gravar')}
          >
            <CircleDot size={15} aria-hidden="true" />
            <span>Gravar tela</span>
          </button>
        </div>
      </header>
      <main className="rk-public-main">{children}</main>
      <footer className="rk-footer">
        Rekfy · Ecossistema Satortenet · Seus vídeos permanecem no seu Google Drive. ·{' '}
        <a href="/privacidade" style={{ color: 'inherit' }}>
          Política de Privacidade
        </a>{' '}
        ·{' '}
        <a href="/termos" style={{ color: 'inherit' }}>
          Termos de Uso
        </a>
      </footer>
    </div>
  );
}

interface WorkspaceLayoutProps {
  readonly currentPath: string;
  readonly auth: AuthState;
  readonly backendBadge: string | null;
  readonly onNavigate: (path: string) => void;
  readonly children: ReactNode;
}

const NAV_ITEMS = [
  { path: '/inicio', label: 'Início', Icon: House },
  { path: '/videos', label: 'Meus vídeos', Icon: Film },
  { path: '/trilhas', label: 'Minhas trilhas', Icon: FolderOpen },
  { path: '/biblioteca', label: 'Minha biblioteca', Icon: Bookmark },
  { path: '/configuracoes', label: 'Configurações', Icon: Settings },
] as const;

export function WorkspaceLayout({
  currentPath,
  auth,
  backendBadge,
  onNavigate,
  children,
}: WorkspaceLayoutProps) {
  const isNavActive = (path: string) =>
    currentPath === path || (path === '/trilhas' && currentPath.startsWith('/trilhas/'));

  return (
    <div className="rk-shell">
      <header className="rk-header">
        <div className="rk-row">
          <Brand onNavigate={onNavigate} />
          {backendBadge && <span className="rk-badge">{backendBadge}</span>}
        </div>
        <div className="rk-row">
          {auth.authenticated && auth.user ? (
            <span className="rk-sub" style={{ marginTop: 0 }}>
              {auth.user.displayName || auth.user.email}
            </span>
          ) : (
            <a className="rk-btn rk-btn--outline" href={rekfyApi.loginUrl(currentPath)}>
              <LogIn size={15} aria-hidden="true" />
              <span>Entrar</span>
            </a>
          )}
          <button
            type="button"
            className="rk-btn rk-btn--primary"
            onClick={() => onNavigate('/gravar')}
          >
            <CircleDot size={15} aria-hidden="true" />
            <span>Gravar tela</span>
          </button>
        </div>
      </header>

      <div className="rk-workspace">
        <aside className="rk-sidebar" aria-label="Navegação principal">
          <button
            type="button"
            className="rk-btn rk-btn--primary rk-btn--full rk-sidebar-cta"
            onClick={() => onNavigate('/gravar')}
          >
            <CircleDot size={15} aria-hidden="true" />
            <span>Nova gravação</span>
          </button>
          <nav className="rk-side-nav">
            {NAV_ITEMS.map(({ path, label, Icon }) => (
              <button
                key={path}
                type="button"
                className={`rk-side-link ${isNavActive(path) ? 'rk-side-link--active' : ''}`}
                aria-current={isNavActive(path) ? 'page' : undefined}
                onClick={() => onNavigate(path)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </aside>
        <main className="rk-workspace-main">{children}</main>
      </div>
    </div>
  );
}

interface ViewerLayoutProps {
  readonly auth: AuthState;
  readonly saveLabel: string;
  readonly saving: boolean;
  readonly saveDisabled: boolean;
  readonly currentPath: string;
  readonly onSave: () => void;
  readonly onNavigate: (path: string) => void;
  readonly children: ReactNode;
}

export function ViewerLayout({
  auth,
  saveLabel,
  saving,
  saveDisabled,
  currentPath,
  onSave,
  onNavigate,
  children,
}: ViewerLayoutProps) {
  return (
    <div className="rk-shell">
      <header className="rk-header">
        <Brand onNavigate={onNavigate} />
        <div className="rk-row">
          <button
            type="button"
            className="rk-btn rk-btn--outline"
            disabled={saveDisabled || saving}
            onClick={onSave}
          >
            <Bookmark size={15} aria-hidden="true" />
            <span>{saving ? 'Salvando...' : saveLabel}</span>
          </button>
          {auth.authenticated ? (
            <button
              type="button"
              className="rk-btn rk-btn--text"
              onClick={() => onNavigate('/biblioteca')}
            >
              <span>Minha biblioteca</span>
            </button>
          ) : (
            <a className="rk-btn rk-btn--text" href={rekfyApi.loginUrl(currentPath)}>
              <LogIn size={15} aria-hidden="true" />
              <span>Entrar</span>
            </a>
          )}
        </div>
      </header>
      <main className="rk-viewer-main">{children}</main>
    </div>
  );
}
