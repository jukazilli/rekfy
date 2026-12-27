import { useState } from 'react';
import { FolderOpen, FolderPlus, LogIn } from 'lucide-react';
import {
  rekfyApi,
  type AuthState,
  type DriveConnectionRecord,
  type TrailRecord,
} from '../api/rekfyApi';
import { ensureTrailFolder, getActiveAccessToken, type DriveFolder } from '../drive';
import type { DriveSessionContext } from '../types/driveSession';
import { Modal } from '../components/Modal';

interface TrailsViewProps {
  readonly auth: AuthState;
  readonly connection: DriveConnectionRecord | null;
  readonly driveRoot: DriveFolder | null;
  readonly trails: readonly TrailRecord[];
  readonly onConnectDrive: () => Promise<DriveSessionContext | null>;
  readonly onDataChanged: () => Promise<void>;
  readonly onNavigate: (path: string) => void;
}

export function TrailsView({
  auth,
  connection,
  driveRoot,
  trails,
  onConnectDrive,
  onDataChanged,
  onNavigate,
}: TrailsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    const clean = title.trim();
    if (!clean) return;
    setError(null);
    setBusy(true);
    try {
      let activeToken = getActiveAccessToken();
      let activeRoot = driveRoot;
      let activeConn = connection;
      if (!activeToken || !activeRoot || !activeConn) {
        const ctx = await onConnectDrive();
        if (!ctx) {
          setBusy(false);
          return;
        }
        activeToken = ctx.accessToken;
        activeRoot = ctx.rootFolder;
        activeConn = ctx.connection ?? activeConn;
      }
      if (!activeToken || !activeRoot || !activeConn) {
        setError('Conecte o Google Drive primeiro.');
        setBusy(false);
        return;
      }
      const folder = await ensureTrailFolder(activeToken, activeRoot.id, clean);
      const { trail } = await rekfyApi.createTrail({
        connectionId: activeConn.id,
        folderId: folder.id,
        title: folder.name,
      });
      await onDataChanged();
      setTitle('');
      setModalOpen(false);
      onNavigate(`/trilhas/${trail.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao criar trilha.');
    } finally {
      setBusy(false);
    }
  };

  if (!auth.authenticated) {
    return (
      <div className="rk-empty">
        <FolderOpen size={32} aria-hidden="true" />
        <p>Entre na sua conta Satortenet para criar e organizar trilhas no Google Drive.</p>
        <a className="rk-btn rk-btn--primary" href={rekfyApi.loginUrl('/trilhas')}>
          <LogIn size={15} aria-hidden="true" />
          <span>Entrar na Satortenet</span>
        </a>
      </div>
    );
  }

  const activeCount = trails.filter((t) => t.status === 'active').length;
  const archivedCount = trails.filter((t) => t.status === 'archived').length;
  const normalizedQuery = query.trim().toLowerCase();
  const filteredTrails = trails.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (normalizedQuery && !t.title.toLowerCase().includes(normalizedQuery)) return false;
    return true;
  });

  return (
    <div className="rk-stack">
      <div className="rk-page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Minhas trilhas</h1>
          <p className="rk-sub">Cada trilha é uma subpasta em Meu Drive / Rekfy.</p>
        </div>
        <button
          type="button"
          className="rk-btn rk-btn--primary"
          onClick={() => {
            setError(null);
            setModalOpen(true);
          }}
        >
          <FolderPlus size={16} aria-hidden="true" />
          <span>Nova trilha</span>
        </button>
      </div>

      {trails.length > 0 && (
        <div className="rk-between">
          <div className="rk-tabs" role="tablist" aria-label="Filtrar trilhas por status">
            <button
              type="button"
              role="tab"
              className="rk-tab"
              aria-selected={statusFilter === 'active'}
              onClick={() => setStatusFilter('active')}
            >
              Ativas ({activeCount})
            </button>
            <button
              type="button"
              role="tab"
              className="rk-tab"
              aria-selected={statusFilter === 'archived'}
              onClick={() => setStatusFilter('archived')}
            >
              Arquivadas ({archivedCount})
            </button>
            <button
              type="button"
              role="tab"
              className="rk-tab"
              aria-selected={statusFilter === 'all'}
              onClick={() => setStatusFilter('all')}
            >
              Todas ({trails.length})
            </button>
          </div>
          <input
            className="rk-input"
            type="search"
            style={{ maxWidth: 280 }}
            placeholder="Buscar trilha..."
            aria-label="Buscar trilha"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}

      {trails.length === 0 ? (
        <div className="rk-empty">
          <FolderOpen size={30} aria-hidden="true" />
          <p>Nenhuma trilha criada ainda.</p>
          <button
            type="button"
            className="rk-btn rk-btn--primary"
            onClick={() => setModalOpen(true)}
          >
            Criar primeira trilha
          </button>
        </div>
      ) : filteredTrails.length === 0 ? (
        <div className="rk-empty">
          <FolderOpen size={28} aria-hidden="true" />
          <p>Nenhuma trilha encontrada para o filtro atual.</p>
          <button
            type="button"
            className="rk-btn rk-btn--outline"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
            }}
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="rk-grid-3">
          {filteredTrails.map((t) => (
            <button
              key={t.id}
              type="button"
              className="rk-tile"
              onClick={() => onNavigate(`/trilhas/${t.id}`)}
            >
              <div className="rk-folder-art">
                <FolderOpen size={28} aria-hidden="true" />
              </div>
              <strong className="rk-tile-title">{t.title}</strong>
              <div className="rk-between">
                <span className="rk-small-muted">{t.video_count ?? 0} vídeos</span>
                <span
                  className={`rk-pill ${
                    t.status === 'archived'
                      ? ''
                      : t.has_active_share
                        ? 'rk-pill--live'
                        : ''
                  }`}
                >
                  {t.status === 'archived'
                    ? 'Arquivada'
                    : t.has_active_share
                      ? 'Publicada'
                      : 'Privada'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {modalOpen && (
        <Modal
          title="Nova trilha"
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="rk-btn rk-btn--outline"
                onClick={() => setModalOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                disabled={busy || !title.trim()}
                onClick={() => void handleCreate()}
              >
                {busy ? 'Criando...' : 'Criar trilha'}
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Nome da trilha</span>
            <input
              className="rk-input"
              placeholder="Ex.: Treinamento financeiro"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          {error && <div className="rk-alert rk-alert--error">{error}</div>}
          <p className="rk-sub">
            Será criada a pasta <strong>Meu Drive / Rekfy / {title || 'Nome da trilha'}</strong>.
          </p>
        </Modal>
      )}
    </div>
  );
}
