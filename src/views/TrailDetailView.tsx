import { useEffect, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CircleDot,
  Copy,
  ExternalLink,
  FolderInput,
  Pencil,
  RefreshCw,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  rekfyApi,
  type ShareLinkResult,
  type TrailRecord,
  type VideoRecord,
} from '../api/rekfyApi';
import {
  checkDriveFolderStatus,
  deleteEmptyDriveFolder,
  getActiveAccessToken,
  moveDriveFile,
  publishDriveFile,
  renameDriveItem,
  type DriveFolder,
} from '../drive';
import { formatClock } from '../utils/format';
import type { DriveSessionContext } from '../types/driveSession';
import { Modal } from '../components/Modal';

interface TrailDetailViewProps {
  readonly trail: TrailRecord | undefined;
  readonly trails: readonly TrailRecord[];
  readonly videos: readonly VideoRecord[];
  readonly driveUnassigned: DriveFolder | null;
  readonly onConnectDrive: () => Promise<DriveSessionContext | null>;
  readonly onDataChanged: () => Promise<void>;
  readonly onRecordInTrail: (trailId: string) => void;
  readonly onNavigate: (path: string) => void;
}

export function TrailDetailView({
  trail,
  trails,
  videos,
  driveUnassigned,
  onConnectDrive,
  onDataChanged,
  onRecordInTrail,
  onNavigate,
}: TrailDetailViewProps) {
  const [notice, setNotice] = useState<{ kind: 'info' | 'success' | 'warn' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareMode, setShareMode] = useState<'anyone' | 'restricted'>('anyone');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [shareCreated, setShareCreated] = useState<ShareLinkResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameVal, setRenameVal] = useState('');

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moveFilesOnDelete, setMoveFilesOnDelete] = useState(false);

  const [lessonRenameTarget, setLessonRenameTarget] = useState<VideoRecord | null>(null);
  const [lessonRenameVal, setLessonRenameVal] = useState('');
  const [lessonMoveTarget, setLessonMoveTarget] = useState<VideoRecord | null>(null);
  const [lessonMoveDestId, setLessonMoveDestId] = useState('');

  if (!trail) {
    return (
      <div className="rk-empty">
        <p>Trilha não encontrada.</p>
        <button type="button" className="rk-btn rk-btn--outline" onClick={() => onNavigate('/trilhas')}>
          Voltar para Minhas trilhas
        </button>
      </div>
    );
  }

  const trailVideos = videos
    .filter((v) => v.trail_id === trail.id)
    .sort((a, b) => a.position - b.position);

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

  const ensureDriveToken = async (): Promise<string | null> => {
    const session = await ensureDriveSession(false);
    return session ? session.accessToken : null;
  };

  const handleReorder = async (index: number, delta: -1 | 1) => {
    const swapIdx = index + delta;
    if (swapIdx < 0 || swapIdx >= trailVideos.length) return;
    const reordered = [...trailVideos];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(swapIdx, 0, moved);
    setBusy(true);
    try {
      await rekfyApi.reorderTrail(
        trail.id,
        reordered.map((v) => v.id),
      );
      await onDataChanged();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao reordenar.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncCheck = async () => {
    setBusy(true);
    try {
      const token = await ensureDriveToken();
      if (!token) {
        setBusy(false);
        return;
      }
      const status = await checkDriveFolderStatus(token, trail.folder_id);
      let folderMessage = '';
      if (!status.exists) {
        folderMessage = status.trashed
          ? 'Pasta da trilha movida para a lixeira no Drive (nada foi recriado).'
          : 'Pasta da trilha não encontrada no Google Drive.';
      } else if (status.name && status.name !== trail.title) {
        await rekfyApi.updateTrail(trail.id, { title: status.name });
        folderMessage = `Pasta renomeada externamente para "${status.name}" e sincronizada.`;
      } else {
        folderMessage = 'Pasta sincronizada com o Google Drive.';
      }

      let missingCount = 0;
      let restoredCount = 0;
      for (const vid of trailVideos) {
        const vStatus = await checkDriveFolderStatus(token, vid.provider_file_id);
        if (!vStatus.exists && vid.publication_state !== 'unavailable') {
          await rekfyApi.updateVideo(vid.id, { publicationState: 'unavailable' });
          missingCount += 1;
        } else if (vStatus.exists && vStatus.name && vid.publication_state === 'unavailable') {
          await rekfyApi.updateVideo(vid.id, { publicationState: 'private' });
          restoredCount += 1;
        }
      }

      await onDataChanged();
      const extraParts: string[] = [];
      if (missingCount > 0) extraParts.push(`${missingCount} aula(s) indisponível(is)`);
      if (restoredCount > 0) extraParts.push(`${restoredCount} aula(s) restaurada(s)`);
      const hasWarn = !status.exists || missingCount > 0;
      setNotice({
        kind: hasWarn ? 'warn' : restoredCount > 0 ? 'info' : 'success',
        text:
          extraParts.length > 0
            ? `${folderMessage} Aulas verificadas (${trailVideos.length}): ${extraParts.join(', ')}.`
            : `${folderMessage} ${trailVideos.length} aula(s) verificada(s) sem divergências.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao verificar pasta.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async () => {
    const clean = renameVal.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const token = await ensureDriveToken();
      if (!token) {
        setNotice({
          kind: 'warn',
          text: 'Autorização do Google Drive necessária para renomear a pasta da trilha.',
        });
        return;
      }
      await renameDriveItem(token, trail.folder_id, clean);
      await rekfyApi.updateTrail(trail.id, { title: clean });
      await onDataChanged();
      setRenameOpen(false);
      setNotice({ kind: 'success', text: 'Trilha renomeada no Drive e na Rekfy.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao renomear.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishTrail = async (rotate = false) => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const restrictedFailures: string[] = [];
      let effectiveShareMode: 'anyone' | 'restricted' = shareMode;
      if (shareMode === 'anyone') {
        const token = await ensureDriveToken();
        if (!token) {
          setNotice({
            kind: 'warn',
            text: 'Autorização do Google Drive necessária para publicar os vídeos selecionados.',
          });
          return;
        }
        for (const vidId of selectedIds) {
          const vid = trailVideos.find((v) => v.id === vidId);
          if (!vid) continue;
          const perm = await publishDriveFile(token, vid.provider_file_id);
          await rekfyApi.updateVideo(vid.id, {
            publicationState: perm.ok ? 'published_anyone' : 'published_restricted',
          });
          if (!perm.ok) restrictedFailures.push(vid.title);
        }
        if (restrictedFailures.length === selectedIds.length) {
          effectiveShareMode = 'restricted';
        }
      } else {
        for (const vidId of selectedIds) {
          await rekfyApi.updateVideo(vidId, { publicationState: 'published_restricted' });
        }
      }
      const { share } = await rekfyApi.shareTrail(trail.id, {
        accessMode: effectiveShareMode,
        videoIds: selectedIds,
        rotate,
      });
      await onDataChanged();
      if (share.updatedExisting || !share.shareUrl) {
        setShareCreated(null);
        setShareOpen(false);
        setNotice({
          kind: restrictedFailures.length > 0 ? 'warn' : 'success',
          text:
            restrictedFailures.length > 0
              ? `Publicação atualizada mantendo o mesmo link (${restrictedFailures.length} vídeo(s) permaneceram restritos pela política do Drive).`
              : 'Publicação atualizada mantendo o mesmo link já enviado aos clientes.',
        });
      } else {
        setShareCreated(share);
        setNotice({
          kind: restrictedFailures.length > 0 ? 'warn' : 'success',
          text:
            restrictedFailures.length > 0
              ? `Link gerado com bloqueio parcial (${restrictedFailures.length} vídeo(s) permaneceram restritos pela política do Drive).`
              : 'Trilha publicada! Somente os vídeos selecionados foram compartilhados (nunca a pasta inteira).',
        });
      }
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao publicar trilha.' });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenShareModal = () => {
    setShareMode(trail.share_access_mode === 'restricted' ? 'restricted' : 'anyone');
    setShareCreated(null);
    if (trail.has_active_share) {
      setSelectedIds([]);
      setShareOpen(true);
      void rekfyApi
        .getTrailShare(trail.id)
        .then(({ activeShare }) => {
          if (activeShare) {
            setShareMode(activeShare.accessMode);
            setSelectedIds(activeShare.videoIds.filter((id) => trailVideos.some((v) => v.id === id)));
          } else {
            setSelectedIds(trailVideos.map((v) => v.id));
          }
        })
        .catch(() => {
          setSelectedIds(trailVideos.map((v) => v.id));
        });
    } else {
      setSelectedIds(trailVideos.map((v) => v.id));
      setShareOpen(true);
    }
  };

  const handleRevoke = async () => {
    setBusy(true);
    try {
      await rekfyApi.revokeTrailShare(trail.id);
      setShareCreated(null);
      setShareOpen(false);
      await onDataChanged();
      setNotice({
        kind: 'info',
        text: 'Link da trilha desativado. Os vídeos permanecem no seu Google Drive.',
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao revogar link.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleArchive = async (targetStatus: 'archived' | 'active') => {
    setBusy(true);
    try {
      await rekfyApi.updateTrail(trail.id, { status: targetStatus });
      setArchiveOpen(false);
      await onDataChanged();
      setNotice({
        kind: 'info',
        text:
          targetStatus === 'archived'
            ? 'Trilha arquivada e link público revogado. Nenhum arquivo foi apagado do Drive.'
            : 'Trilha reativada. Você pode compartilhá-la novamente quando desejar.',
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha ao atualizar status da trilha.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRenameLesson = async () => {
    const clean = lessonRenameVal.trim();
    if (!lessonRenameTarget || !clean) return;
    setBusy(true);
    try {
      const token = await ensureDriveToken();
      if (!token) {
        setNotice({
          kind: 'warn',
          text: 'Autorização do Google Drive necessária para renomear a aula.',
        });
        return;
      }
      await renameDriveItem(token, lessonRenameTarget.provider_file_id, clean);
      await rekfyApi.updateVideo(lessonRenameTarget.id, { title: clean });
      await onDataChanged();
      setLessonRenameTarget(null);
      setNotice({ kind: 'success', text: 'Aula renomeada no Drive e na Rekfy.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao renomear aula.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMoveLesson = async () => {
    if (!lessonMoveTarget) return;
    setBusy(true);
    try {
      const destTrail = trails.find((t) => t.id === lessonMoveDestId) ?? null;
      const session = await ensureDriveSession(!destTrail);
      if (!session) {
        setNotice({
          kind: 'warn',
          text: 'Autorização do Google Drive necessária para mover a aula.',
        });
        return;
      }
      const addParent = destTrail?.folder_id ?? session.unassignedFolderId;
      if (!addParent) {
        setNotice({
          kind: 'warn',
          text: 'Não foi possível localizar a pasta de destino no Google Drive.',
        });
        return;
      }
      await moveDriveFile(session.accessToken, lessonMoveTarget.provider_file_id, addParent, trail.folder_id);
      await rekfyApi.updateVideo(lessonMoveTarget.id, { trailId: destTrail?.id ?? null });
      await onDataChanged();
      setLessonMoveTarget(null);
      setNotice({ kind: 'success', text: 'Aula movida sem duplicação.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao mover aula.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTrail = async () => {
    setBusy(true);
    try {
      if (trailVideos.length === 0) {
        const token = getActiveAccessToken();
        if (token) {
          await deleteEmptyDriveFolder(token, trail.folder_id).catch(() => {});
        }
      } else if (moveFilesOnDelete) {
        const session = await ensureDriveSession(true);
        if (!session || !session.unassignedFolderId) {
          setNotice({
            kind: 'warn',
            text: 'Autorização do Google Drive necessária para mover os arquivos para Sem trilha.',
          });
          setBusy(false);
          return;
        }
        for (const vid of trailVideos) {
          await moveDriveFile(
            session.accessToken,
            vid.provider_file_id,
            session.unassignedFolderId,
            trail.folder_id,
          );
        }
      }
      await rekfyApi.deleteTrail(trail.id);
      await onDataChanged();
      setDeleteOpen(false);
      onNavigate('/trilhas');
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Falha ao remover trilha.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rk-stack">
      <button
        type="button"
        className="rk-btn rk-btn--text"
        style={{ justifySelf: 'start', paddingLeft: 0 }}
        onClick={() => onNavigate('/trilhas')}
      >
        <ArrowLeft size={15} aria-hidden="true" />
        <span>Minhas trilhas</span>
      </button>

      <div className="rk-page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>{trail.title}</h1>
          <p className="rk-sub">
            {trailVideos.length} vídeos ·{' '}
            {trail.status === 'archived'
              ? 'Arquivada'
              : trail.has_active_share
                ? 'Publicada'
                : 'Privada'}
          </p>
        </div>
        <div className="rk-row">
          {trail.status === 'archived' ? (
            <button
              type="button"
              className="rk-btn rk-btn--outline"
              disabled={busy}
              onClick={() => void handleToggleArchive('active')}
            >
              <ArchiveRestore size={15} aria-hidden="true" />
              <span>Reativar trilha</span>
            </button>
          ) : (
            <button
              type="button"
              className="rk-btn rk-btn--outline"
              disabled={busy}
              onClick={() => setArchiveOpen(true)}
            >
              <Archive size={15} aria-hidden="true" />
              <span>Arquivar</span>
            </button>
          )}
          <button
            type="button"
            className="rk-btn rk-btn--primary"
            disabled={trailVideos.length === 0 || trail.status === 'archived'}
            onClick={handleOpenShareModal}
          >
            <Share2 size={15} aria-hidden="true" />
            <span>Compartilhar trilha</span>
          </button>
        </div>
      </div>

      {trail.status === 'archived' && (
        <div className="rk-alert rk-alert--info" role="status">
          Esta trilha está arquivada e não possui link público ativo. Seus vídeos continuam
          preservados no Google Drive.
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

      <div className="rk-between">
        <div className="rk-row">
          <a
            className="rk-btn rk-btn--outline"
            href={`https://drive.google.com/drive/folders/${encodeURIComponent(trail.folder_id)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={15} aria-hidden="true" />
            <span>Abrir pasta no Drive</span>
          </a>
          <button
            type="button"
            className="rk-btn rk-btn--outline"
            onClick={() => onRecordInTrail(trail.id)}
          >
            <CircleDot size={15} aria-hidden="true" />
            <span>Gravar aula aqui</span>
          </button>
          <button
            type="button"
            className="rk-btn rk-btn--outline"
            disabled={busy}
            onClick={() => void handleSyncCheck()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Verificar pasta</span>
          </button>
        </div>
        <div className="rk-row">
          <button
            type="button"
            className="rk-icon-btn"
            aria-label="Renomear trilha"
            onClick={() => {
              setRenameVal(trail.title);
              setRenameOpen(true);
            }}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rk-icon-btn rk-icon-btn--danger"
            aria-label="Excluir trilha"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {trailVideos.length === 0 ? (
        <div className="rk-empty">
          <p>Nenhum vídeo nesta trilha ainda.</p>
          <button
            type="button"
            className="rk-btn rk-btn--primary"
            onClick={() => onRecordInTrail(trail.id)}
          >
            Gravar primeiro vídeo
          </button>
        </div>
      ) : (
        <div className="rk-list">
          {trailVideos.map((v, i) => (
            <div key={v.id} className="rk-list-row">
              <span className="rk-small-muted">{i + 1}</span>
              <div className="rk-list-meta">
                <strong>{v.title}</strong>
                <span className="rk-small-muted">
                  {formatClock(v.duration_ms)} ·{' '}
                  {v.publication_state === 'published_anyone'
                    ? 'Público (link)'
                    : v.publication_state === 'published_restricted'
                      ? 'Restrito'
                      : v.publication_state === 'unavailable'
                        ? 'Indisponível no Drive'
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
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                )}
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Renomear aula"
                  onClick={() => {
                    setLessonRenameTarget(v);
                    setLessonRenameVal(v.title);
                  }}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Mover aula"
                  onClick={() => {
                    setLessonMoveTarget(v);
                    setLessonMoveDestId('');
                  }}
                >
                  <FolderInput size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Mover acima"
                  disabled={busy || i === 0}
                  onClick={() => void handleReorder(i, -1)}
                >
                  <ArrowUp size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rk-icon-btn"
                  aria-label="Mover abaixo"
                  disabled={busy || i === trailVideos.length - 1}
                  onClick={() => void handleReorder(i, 1)}
                >
                  <ArrowDown size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {shareOpen && (
        <Modal
          title="Compartilhar trilha"
          onClose={() => setShareOpen(false)}
          footer={
            shareCreated ? (
              <>
                <button type="button" className="rk-btn rk-btn--danger" disabled={busy} onClick={() => void handleRevoke()}>
                  Desativar link
                </button>
                {shareCreated.token && (
                  <button
                    type="button"
                    className="rk-btn rk-btn--primary"
                    onClick={() => {
                      const tok = shareCreated.token;
                      setShareOpen(false);
                      if (tok) onNavigate(`/t/${tok}`);
                    }}
                  >
                    Abrir como espectador
                  </button>
                )}
              </>
            ) : (
              <>
                {trail.has_active_share && (
                  <>
                    <button type="button" className="rk-btn rk-btn--danger" disabled={busy} onClick={() => void handleRevoke()}>
                      Revogar link atual
                    </button>
                    <button
                      type="button"
                      className="rk-btn rk-btn--outline"
                      disabled={busy || selectedIds.length === 0}
                      onClick={() => void handlePublishTrail(true)}
                    >
                      Gerar novo link
                    </button>
                  </>
                )}
                <button type="button" className="rk-btn rk-btn--outline" onClick={() => setShareOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="rk-btn rk-btn--primary"
                  disabled={busy || selectedIds.length === 0}
                  onClick={() => void handlePublishTrail(false)}
                >
                  {busy
                    ? 'Publicando...'
                    : trail.has_active_share
                      ? 'Atualizar publicação (manter link)'
                      : 'Gerar link da trilha'}
                </button>
              </>
            )
          }
        >
          {shareCreated ? (
            <>
              <div className="rk-alert rk-alert--success">Link da trilha criado.</div>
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
              {trail.has_active_share && (
                <div className="rk-alert rk-alert--info">
                  <strong>Link ativo preservado:</strong> atualizar a publicação mantém o mesmo
                  link já enviado aos clientes. Clique em &ldquo;Gerar novo link&rdquo; apenas se
                  quiser invalidar o link anterior.
                </div>
              )}
              <label className="rk-radio-card">
                <input type="radio" checked={shareMode === 'anyone'} onChange={() => setShareMode('anyone')} />
                <span>
                  <strong>Qualquer pessoa com o link</strong>
                  <span className="rk-toggle-hint">Aplica permissão de leitor somente nos vídeos selecionados.</span>
                </span>
              </label>
              <label className="rk-radio-card">
                <input type="radio" checked={shareMode === 'restricted'} onChange={() => setShareMode('restricted')} />
                <span>
                  <strong>Restrito</strong>
                  <span className="rk-toggle-hint">Mantém as permissões existentes no Drive.</span>
                </span>
              </label>
              <div className="rk-stack" style={{ gap: 6 }}>
                <strong style={{ fontSize: 13 }}>Aulas incluídas na publicação:</strong>
                {trailVideos.map((v) => (
                  <label key={v.id} className="rk-row" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(v.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked ? [...prev, v.id] : prev.filter((id) => id !== v.id),
                        )
                      }
                    />
                    <span>{v.title}</span>
                  </label>
                ))}
              </div>
              <p className="rk-sub">A pasta no Drive nunca será compartilhada por inteiro.</p>
            </>
          )}
        </Modal>
      )}

      {renameOpen && (
        <Modal
          title="Renomear trilha"
          onClose={() => setRenameOpen(false)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setRenameOpen(false)}>
                Cancelar
              </button>
              <button type="button" className="rk-btn rk-btn--primary" disabled={busy} onClick={() => void handleRename()}>
                Salvar
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Novo nome</span>
            <input className="rk-input" value={renameVal} onChange={(e) => setRenameVal(e.target.value)} />
          </label>
        </Modal>
      )}

      {archiveOpen && (
        <Modal
          title="Arquivar trilha?"
          onClose={() => setArchiveOpen(false)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setArchiveOpen(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                disabled={busy}
                onClick={() => void handleToggleArchive('archived')}
              >
                Confirmar arquivamento
              </button>
            </>
          }
        >
          <p className="rk-sub">
            Arquivar revoga imediatamente o link público da trilha sem apagar vídeos ou pastas no
            Google Drive.
          </p>
        </Modal>
      )}

      {lessonRenameTarget && (
        <Modal
          title="Renomear aula"
          onClose={() => setLessonRenameTarget(null)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setLessonRenameTarget(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                disabled={busy || !lessonRenameVal.trim()}
                onClick={() => void handleRenameLesson()}
              >
                Salvar
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Novo título</span>
            <input
              className="rk-input"
              value={lessonRenameVal}
              onChange={(e) => setLessonRenameVal(e.target.value)}
            />
          </label>
        </Modal>
      )}

      {lessonMoveTarget && (
        <Modal
          title="Mover aula"
          onClose={() => setLessonMoveTarget(null)}
          footer={
            <>
              <button type="button" className="rk-btn rk-btn--outline" onClick={() => setLessonMoveTarget(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                disabled={busy}
                onClick={() => void handleMoveLesson()}
              >
                Mover
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Trilha de destino</span>
            <select
              className="rk-select"
              value={lessonMoveDestId}
              onChange={(e) => setLessonMoveDestId(e.target.value)}
            >
              <option value="">Sem trilha</option>
              {trails
                .filter((t) => t.id !== trail.id && t.status === 'active')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>
          </label>
          <p className="rk-sub">O arquivo será movido no Google Drive sem duplicação.</p>
        </Modal>
      )}

      {deleteOpen && (
        <Modal
          title="Excluir trilha?"
          onClose={() => {
            setDeleteOpen(false);
            setMoveFilesOnDelete(false);
          }}
          footer={
            <>
              <button
                type="button"
                className="rk-btn rk-btn--outline"
                onClick={() => {
                  setDeleteOpen(false);
                  setMoveFilesOnDelete(false);
                }}
              >
                Cancelar
              </button>
              <button type="button" className="rk-btn rk-btn--danger" disabled={busy} onClick={() => void handleDeleteTrail()}>
                Confirmar
              </button>
            </>
          }
        >
          {trailVideos.length > 0 ? (
            <div className="rk-stack">
              <p className="rk-sub">
                Nenhum arquivo será apagado do Google Drive. Sem a opção abaixo, os vídeos ficam
                desvinculados para &ldquo;Sem trilha&rdquo; na Rekfy mantendo a pasta original no
                Drive.
              </p>
              <label className="rk-row" style={{ cursor: 'pointer', alignItems: 'flex-start' }}>
                <input
                  type="checkbox"
                  checked={moveFilesOnDelete}
                  onChange={(e) => setMoveFilesOnDelete(e.target.checked)}
                  style={{ marginTop: 3 }}
                />
                <span style={{ fontSize: 13 }}>
                  Mover também os arquivos para <strong>Meu Drive / Rekfy / Sem trilha</strong> no
                  Google Drive
                </span>
              </label>
            </div>
          ) : (
            <p className="rk-sub">
              A trilha está vazia. Sua referência será removida e a pasta vazia será enviada à
              lixeira do Drive se conectado.
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
