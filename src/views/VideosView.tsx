import { useEffect, useState } from 'react';
import {
  Check,
  CircleDot,
  Copy,
  ExternalLink,
  Film,
  FolderInput,
  LogIn,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  rekfyApi,
  type AuthState,
  type ShareLinkResult,
  type TrailRecord,
  type VideoRecord,
} from '../api/rekfyApi';
import {
  getActiveAccessToken,
  moveDriveFile,
  publishDriveFile,
  renameDriveItem,
  trashDriveFile,
  type DriveFolder,
} from '../drive';
import { formatClock } from '../utils/format';
import type { DriveSessionContext } from '../types/driveSession';
import { Modal } from '../components/Modal';

interface VideosViewProps {
  readonly auth: AuthState;
  readonly videos: readonly VideoRecord[];
  readonly trails: readonly TrailRecord[];
  readonly driveUnassigned: DriveFolder | null;
  readonly onConnectDrive: () => Promise<DriveSessionContext | null>;
  readonly onDataChanged: () => Promise<void>;
  readonly onNavigate: (path: string) => void;
}

export function VideosView({
  auth,
  videos,
  trails,
  driveUnassigned,
  onConnectDrive,
  onDataChanged,
  onNavigate,
}: VideosViewProps) {
  const [notice, setNotice] = useState<{ kind: 'info' | 'success' | 'warn' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [query, setQuery] = useState('');
  const [trailFilter, setTrailFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'private' | 'unavailable'>('all');

  const [renameTarget, setRenameTarget] = useState<VideoRecord | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [moveTarget, setMoveTarget] = useState<VideoRecord | null>(null);
  const [moveTrailId, setMoveTrailId] = useState('');

  const [shareTarget, setShareTarget] = useState<VideoRecord | null>(null);
  const [shareMode, setShareMode] = useState<'anyone' | 'restricted'>('anyone');
  const [shareCreated, setShareCreated] = useState<ShareLinkResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const [deleteTarget, setDeleteTarget] = useState<{ video: VideoRecord; trashDrive: boolean } | null>(null);

  const ensureDriveSession = async (
    requireUnassigned = false,
  ): Promise<{ accessToken: string; unassignedFolderId: string | null } | null> => {
    const existing = getActiveAccessToken();
    if (existing && (!requireUnassigned || driveUnassigned?.id)) {
      return { accessToken: existing, unassignedFolderId: driveUnassigned?.id ?? null };
    }
    const ctx = await onConnectDrive();
    if (!ctx) return null;
    return { accessToken: ctx.accessToken, unassignedFolderId: ctx.unassignedFolder.id };
  };

  const trailName = (id: string | null) => trails.find((t) => t.id === id)?.title ?? 'Sem trilha';

  const handleRename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    setBusy(true);
    try {
      const session = await ensureDriveSession(false);
      if (!session) {
        setNotice({
          kind: 'warn',
          text: 'Autorização do Google Drive necessária para renomear o arquivo.',
        });
        return;
      }
      await renameDriveItem(session.accessToken, renameTarget.provider_file_id, renameValue.trim());
      await rekfyApi.updateVideo(renameTarget.id, { title: renameValue.trim() });
      await onDataChanged();
      setRenameTarget(null);
      setNotice({ kind: 'success', text: 'Título atualizado no Drive e na Rekfy.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao renomear.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async () => {
    if (!moveTarget) return;
    setBusy(true);
    try {
      const destTrail = trails.find((t) => t.id === moveTrailId) ?? null;
      const oldTrail = trails.find((t) => t.id === moveTarget.trail_id) ?? null;
      const needsUnassigned = !destTrail || !oldTrail;
      const session = await ensureDriveSession(needsUnassigned);
      if (!session) {
        setNotice({
          kind: 'warn',
          text: 'Autorização do Google Drive necessária para mover o arquivo.',
        });
        return;
      }
      const addParent = destTrail?.folder_id ?? session.unassignedFolderId;
      const removeParent = oldTrail?.folder_id ?? session.unassignedFolderId ?? undefined;
      if (!addParent) {
        setNotice({
          kind: 'warn',
          text: 'Não foi possível localizar a pasta de destino no Google Drive.',
        });
        return;
      }
      await moveDriveFile(session.accessToken, moveTarget.provider_file_id, addParent, removeParent);
      await rekfyApi.updateVideo(moveTarget.id, { trailId: destTrail?.id ?? null });
      await onDataChanged();
      setMoveTarget(null);
      setNotice({ kind: 'success', text: 'Vídeo movido sem duplicação.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao mover vídeo.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (rotate = false) => {
    if (!shareTarget) return;
    setBusy(true);
    try {
      let effectiveMode = shareMode;
      let warning = '';
      if (shareMode === 'anyone') {
        const session = await ensureDriveSession(false);
        if (!session) {
          setNotice({
            kind: 'warn',
            text: "Autorização do Google Drive necessária para publicar como 'Qualquer pessoa com o link'.",
          });
          return;
        }
        const perm = await publishDriveFile(session.accessToken, shareTarget.provider_file_id);
        if (!perm.ok) {
          effectiveMode = 'restricted';
          warning = ` (${perm.message})`;
        }
      }
      const { share } = await rekfyApi.shareVideo(shareTarget.id, effectiveMode, rotate);
      await onDataChanged();
      if (share.updatedExisting || !share.shareUrl) {
        setShareCreated(null);
        setShareTarget(null);
        setNotice({
          kind: warning ? 'warn' : 'success',
          text: `Acesso atualizado mantendo o mesmo link${warning}`,
        });
      } else {
        setShareCreated(share);
        setNotice({ kind: warning ? 'warn' : 'success', text: `Link gerado${warning}` });
      }
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao compartilhar.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (video: VideoRecord) => {
    setBusy(true);
    try {
      await rekfyApi.revokeVideoShare(video.id);
      setShareCreated(null);
      setShareTarget(null);
      await onDataChanged();
      setNotice({
        kind: 'info',
        text: 'Link Rekfy desativado. Permissões diretas no Google Drive permanecem gerenciáveis pelo Drive.',
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao revogar link.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      if (deleteTarget.trashDrive) {
        const session = await ensureDriveSession(false);
        if (!session) {
          setBusy(false);
          return;
        }
        await trashDriveFile(session.accessToken, deleteTarget.video.provider_file_id);
      }
      await rekfyApi.deleteVideo(deleteTarget.video.id);
      await onDataChanged();
      setDeleteTarget(null);
      setNotice({
        kind: 'success',
        text: deleteTarget.trashDrive
          ? 'Arquivo enviado à lixeira do Google Drive e referência removida.'
          : 'Referência removida da Rekfy. O arquivo continua no seu Google Drive.',
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao excluir.' });
    } finally {
      setBusy(false);
    }
  };

  if (!auth.authenticated) {
    return (
      <div className="rk-empty">
        <Film size={32} aria-hidden="true" />
        <p>Entre na sua conta Satortenet para gerenciar seus vídeos gravados.</p>
        <a className="rk-btn rk-btn--primary" href={rekfyApi.loginUrl('/videos')}>
          <LogIn size={15} aria-hidden="true" />
          <span>Entrar na Satortenet</span>
        </a>
      </div>
    );
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filteredVideos = videos.filter((v) => {
    if (normalizedQuery && !v.title.toLowerCase().includes(normalizedQuery)) return false;
    if (trailFilter === 'unassigned' && v.trail_id !== null) return false;
    if (trailFilter !== 'all' && trailFilter !== 'unassigned' && v.trail_id !== trailFilter) {
      return false;
    }
    if (statusFilter === 'published' && !v.has_active_share) return false;
    if (
      statusFilter === 'private' &&
      (v.has_active_share || v.publication_state === 'unavailable')
    ) {
      return false;
    }
    if (statusFilter === 'unavailable' && v.publication_state !== 'unavailable') return false;
    return true;
  });

  return (
    <div className="rk-stack">
      <div className="rk-page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Meus vídeos</h1>
          <p className="rk-sub">{videos.length} gravações registradas no Neon · arquivos no Google Drive</p>
        </div>
        <button
          type="button"
          className="rk-btn rk-btn--primary"
          onClick={() => onNavigate('/gravar')}
        >
          <CircleDot size={15} aria-hidden="true" />
          <span>Gravar tela</span>
        </button>
      </div>

      {videos.length > 0 && (
        <div className="rk-row">
          <input
            className="rk-input"
            type="search"
            style={{ flex: '1 1 220px', minWidth: 180 }}
            placeholder="Buscar vídeo..."
            aria-label="Buscar vídeo"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="rk-select"
            style={{ flex: '0 1 220px', minWidth: 160 }}
            aria-label="Filtrar por trilha"
            value={trailFilter}
            onChange={(e) => setTrailFilter(e.target.value)}
          >
            <option value="all">Todas as trilhas</option>
            <option value="unassigned">Sem trilha</option>
            {trails.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <select
            className="rk-select"
            style={{ flex: '0 1 180px', minWidth: 150 }}
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'published' | 'private' | 'unavailable')
            }
          >
            <option value="all">Todos os status</option>
            <option value="published">Publicados</option>
            <option value="private">Privados</option>
            <option value="unavailable">Indisponíveis</option>
          </select>
        </div>
      )}

      {notice && (
        <div
          className={`rk-alert ${
            notice.kind === 'error'
              ? 'rk-alert--error'
              : notice.kind === 'success'
                ? 'rk-alert--success'
                : notice.kind === 'info'
                  ? 'rk-alert--info'
                  : ''
          }`}
          role="status"
        >
          {notice.text}
        </div>
      )}

      {videos.length === 0 ? (
        <div className="rk-empty">
          <Film size={30} aria-hidden="true" />
          <p>Nenhum vídeo salvo ainda.</p>
          <button
            type="button"
            className="rk-btn rk-btn--primary"
            onClick={() => onNavigate('/gravar')}
          >
            Gravar primeiro vídeo
          </button>
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="rk-empty">
          <Film size={28} aria-hidden="true" />
          <p>Nenhum vídeo encontrado para os filtros selecionados.</p>
          <button
            type="button"
            className="rk-btn rk-btn--outline"
            onClick={() => {
              setQuery('');
              setTrailFilter('all');
              setStatusFilter('all');
            }}
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="rk-list">
          {filteredVideos.map((v, i) => (
            <div key={v.id} className="rk-list-row">
              <span className="rk-small-muted">{i + 1}</span>
              <div className="rk-list-meta">
                <strong>{v.title}</strong>
                <span className="rk-small-muted">
                  {formatClock(v.duration_ms)} · {trailName(v.trail_id)} ·{' '}
                  {v.publication_state === 'unavailable'
                    ? 'Indisponível'
                    : v.has_active_share
                      ? 'Publicado'
                      : 'Privado'}
                </span>
              </div>
              <div className="rk-row">
                {v.web_view_link && (
                  <a
                    className="rk-icon-btn"
                    href={v.web_view_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Abrir no Google Drive"
                    title="Abrir no Google Drive"
                  >
                    <ExternalLink size={16} aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Renomear vídeo"
                  onClick={() => {
                    setRenameTarget(v);
                    setRenameValue(v.title);
                  }}
                >
                  <Pencil size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Mover para trilha"
                  onClick={() => {
                    setMoveTarget(v);
                    setMoveTrailId(v.trail_id ?? '');
                  }}
                >
                  <FolderInput size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Compartilhar vídeo"
                  onClick={() => {
                    setShareTarget(v);
                    setShareMode(v.share_access_mode === 'restricted' ? 'restricted' : 'anyone');
                    setShareCreated(null);
                  }}
                >
                  <Share2 size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rk-icon-btn rk-icon-btn--danger"
                  aria-label="Remover ou excluir"
                  onClick={() => setDeleteTarget({ video: v, trashDrive: false })}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {renameTarget && (
        <Modal
          title="Renomear vídeo"
          onClose={() => setRenameTarget(null)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setRenameTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="rk-btn rk-btn--primary" disabled={busy} onClick={() => void handleRename()}>
                Salvar
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Novo título</span>
            <input className="rk-input" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
          </label>
        </Modal>
      )}

      {moveTarget && (
        <Modal
          title="Mover vídeo"
          onClose={() => setMoveTarget(null)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setMoveTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="rk-btn rk-btn--primary" disabled={busy} onClick={() => void handleMove()}>
                Mover
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Trilha de destino</span>
            <select className="rk-select" value={moveTrailId} onChange={(e) => setMoveTrailId(e.target.value)}>
              <option value="">Sem trilha</option>
              {trails.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
          <p className="rk-sub">O arquivo será movido no Google Drive sem duplicação.</p>
        </Modal>
      )}

      {shareTarget && (
        <Modal
          title="Compartilhar vídeo"
          onClose={() => setShareTarget(null)}
          footer={
            shareCreated ? (
              <>
                <button
                  type="button"
                  className="rk-btn rk-btn--danger"
                  disabled={busy}
                  onClick={() => void handleRevoke(shareTarget)}
                >
                  Desativar link
                </button>
                {shareCreated.token && (
                  <button
                    type="button"
                    className="rk-btn rk-btn--primary"
                    onClick={() => {
                      const tok = shareCreated.token;
                      setShareTarget(null);
                      if (tok) onNavigate(`/v/${tok}`);
                    }}
                  >
                    Abrir como espectador
                  </button>
                )}
              </>
            ) : (
              <>
                {shareTarget.has_active_share && (
                  <>
                    <button
                      type="button"
                      className="rk-btn rk-btn--danger"
                      disabled={busy}
                      onClick={() => void handleRevoke(shareTarget)}
                    >
                      Revogar link atual
                    </button>
                    <button
                      type="button"
                      className="rk-btn rk-btn--outline"
                      disabled={busy}
                      onClick={() => void handlePublish(true)}
                    >
                      Gerar novo link
                    </button>
                  </>
                )}
                <button type="button" className="rk-btn rk-btn--outline" onClick={() => setShareTarget(null)}>
                  Cancelar
                </button>
                <button type="button" className="rk-btn rk-btn--primary" disabled={busy} onClick={() => void handlePublish(false)}>
                  {shareTarget.has_active_share ? 'Atualizar acesso (manter link)' : 'Gerar link'}
                </button>
              </>
            )
          }
        >
          {shareCreated ? (
            <>
              <div className="rk-alert rk-alert--success">Link opaco gerado com sucesso.</div>
              {shareCreated.shareUrl && (
                <>
                  <input className="rk-input" readOnly value={shareCreated.shareUrl} />
                  <button
                    type="button"
                    className="rk-btn rk-btn--outline"
                    onClick={() => {
                      if (!shareCreated.shareUrl) return;
                      void navigator.clipboard?.writeText(shareCreated.shareUrl);
                      setCopied(true);
                    }}
                  >
                    {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    <span>{copied ? 'Copiado!' : 'Copiar link'}</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <label className="rk-radio-card">
                <input
                  type="radio"
                  name="vid-share-mode"
                  checked={shareMode === 'anyone'}
                  onChange={() => setShareMode('anyone')}
                />
                <span>
                  <strong>Qualquer pessoa com o link</strong>
                  <span className="rk-toggle-hint">Leitor apenas neste arquivo (sem descoberta).</span>
                </span>
              </label>
              <label className="rk-radio-card">
                <input
                  type="radio"
                  name="vid-share-mode"
                  checked={shareMode === 'restricted'}
                  onChange={() => setShareMode('restricted')}
                />
                <span>
                  <strong>Restrito</strong>
                  <span className="rk-toggle-hint">Mantém apenas as permissões já existentes no Drive.</span>
                </span>
              </label>
            </>
          )}
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          title="Remover vídeo"
          onClose={() => setDeleteTarget(null)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setDeleteTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="rk-btn rk-btn--danger" disabled={busy} onClick={() => void handleDelete()}>
                Confirmar
              </button>
            </>
          }
        >
          <label className="rk-radio-card">
            <input
              type="radio"
              checked={!deleteTarget.trashDrive}
              onChange={() => setDeleteTarget({ video: deleteTarget.video, trashDrive: false })}
            />
            <span>
              <strong>Remover somente da Rekfy</strong>
              <span className="rk-toggle-hint">O arquivo original permanece no Google Drive.</span>
            </span>
          </label>
          <label className="rk-radio-card">
            <input
              type="radio"
              checked={deleteTarget.trashDrive}
              onChange={() => setDeleteTarget({ video: deleteTarget.video, trashDrive: true })}
            />
            <span>
              <strong>Enviar arquivo à lixeira do Drive</strong>
              <span className="rk-toggle-hint">Remove também a referência da Rekfy.</span>
            </span>
          </label>
        </Modal>
      )}
    </div>
  );
}
