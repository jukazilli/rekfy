import { CircleDot, Film, FolderOpen, FolderPlus, LogIn } from 'lucide-react';
import { rekfyApi, type AuthState, type TrailRecord, type VideoRecord } from '../api/rekfyApi';
import { formatClock } from '../utils/format';

interface WorkspaceHomeViewProps {
  readonly auth: AuthState;
  readonly trails: readonly TrailRecord[];
  readonly videos: readonly VideoRecord[];
  readonly onNavigate: (path: string) => void;
}

export function WorkspaceHomeView({
  auth,
  trails,
  videos,
  onNavigate,
}: WorkspaceHomeViewProps) {
  return (
    <div className="rk-stack" style={{ gap: 22 }}>
      <div className="rk-page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1>Seu espaço de trabalho</h1>
          <p className="rk-sub">Grave orientações, organize trilhas e compartilhe com clientes.</p>
        </div>
        <button
          type="button"
          className="rk-btn rk-btn--primary"
          onClick={() => onNavigate('/gravar')}
        >
          <CircleDot size={16} aria-hidden="true" />
          <span>Nova gravação</span>
        </button>
      </div>

      {!auth.authenticated && (
        <div className="rk-alert rk-alert--info">
          <div className="rk-between">
            <div>
              <strong>Você está em modo visitante</strong>
              <p className="rk-sub">
                Você já pode gravar e baixar localmente. Entre com sua conta Satortenet para salvar
                vídeos em trilhas no Google Drive e gerenciar links.
              </p>
            </div>
            <a className="rk-btn rk-btn--primary" href={rekfyApi.loginUrl('/inicio')}>
              <LogIn size={15} aria-hidden="true" />
              <span>Entrar na Satortenet</span>
            </a>
          </div>
        </div>
      )}

      <section className="rk-stack">
        <div className="rk-between">
          <h2>Minhas trilhas</h2>
          <button type="button" className="rk-btn rk-btn--text" onClick={() => onNavigate('/trilhas')}>
            Ver todas
          </button>
        </div>
        {trails.length > 0 ? (
          <div className="rk-grid-3">
            {trails.slice(0, 3).map((t) => (
              <button
                key={t.id}
                type="button"
                className="rk-tile"
                onClick={() => onNavigate(`/trilhas/${t.id}`)}
              >
                <div className="rk-folder-art">
                  <FolderOpen size={26} aria-hidden="true" />
                </div>
                <strong className="rk-tile-title">{t.title}</strong>
                <div className="rk-between">
                  <span className="rk-small-muted">{t.video_count ?? 0} vídeos</span>
                  <span className={`rk-pill ${t.has_active_share ? 'rk-pill--live' : ''}`}>
                    {t.has_active_share ? 'Publicada' : 'Privada'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rk-empty">
            <FolderPlus size={28} aria-hidden="true" />
            <p>
              {auth.authenticated
                ? 'Crie sua primeira trilha para organizar vídeos de treinamento.'
                : 'Entre na sua conta Satortenet para criar e sincronizar trilhas no Drive.'}
            </p>
            <button
              type="button"
              className="rk-btn rk-btn--outline"
              onClick={() => onNavigate('/trilhas')}
            >
              Ir para trilhas
            </button>
          </div>
        )}
      </section>

      <section className="rk-stack">
        <div className="rk-between">
          <h2>Últimas gravações</h2>
          <button type="button" className="rk-btn rk-btn--text" onClick={() => onNavigate('/videos')}>
            Ver todas
          </button>
        </div>
        {videos.length > 0 ? (
          <div className="rk-list">
            {videos.slice(0, 5).map((v, i) => (
              <div key={v.id} className="rk-list-row">
                <span className="rk-small-muted">{i + 1}</span>
                <div className="rk-list-meta">
                  <strong>{v.title}</strong>
                  <span className="rk-small-muted">
                    {formatClock(v.duration_ms)} ·{' '}
                    {v.has_active_share ? 'Link ativo' : 'Privado'}
                  </span>
                </div>
                <button
                  type="button"
                  className="rk-btn rk-btn--outline"
                  onClick={() => onNavigate('/videos')}
                >
                  <span>Gerenciar</span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="rk-empty">
            <Film size={28} aria-hidden="true" />
            <p>Nenhuma gravação registrada ainda.</p>
            <button
              type="button"
              className="rk-btn rk-btn--primary"
              onClick={() => onNavigate('/gravar')}
            >
              <CircleDot size={15} aria-hidden="true" />
              <span>Gravar primeiro vídeo</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
