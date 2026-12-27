import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  CircleDot,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FolderPlus,
  HardDrive,
  LogIn,
  Mic,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  Share2,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  rekfyApi,
  type AuthState,
  type DriveConnectionRecord,
  type ShareLinkResult,
  type TrailRecord,
  type VideoRecord,
} from '../api/rekfyApi';
import {
  ensureTrailFolder,
  getActiveAccessToken,
  getConfiguredGoogleClientId,
  initiateResumableUpload,
  publishDriveFile,
  queryResumableOffset,
  runResumableUpload,
  type DriveFolder,
  type DriveStorageQuota,
  type ResumableSessionState,
} from '../drive';
import { RECORDING_CONFIG, useRecorderEngine, type CaptureOptions } from '../recorder';
import type { DriveSessionContext } from '../types/driveSession';
import { formatBytes, formatClock, safeFileName } from '../utils/format';
import { Modal } from '../components/Modal';

interface RecorderViewProps {
  readonly auth: AuthState;
  readonly connection: DriveConnectionRecord | null;
  readonly trails: readonly TrailRecord[];
  readonly driveConnected: boolean;
  readonly driveQuota: DriveStorageQuota | null;
  readonly driveRoot: DriveFolder | null;
  readonly driveUnassigned: DriveFolder | null;
  readonly initialTrailId?: string | null;
  readonly onConnectDrive: () => Promise<DriveSessionContext | null>;
  readonly onRefreshQuota: () => Promise<void>;
  readonly onDataChanged: () => Promise<void>;
  readonly onNavigate: (path: string) => void;
}

export function RecorderView({
  auth,
  connection,
  trails,
  driveConnected,
  driveQuota,
  driveRoot,
  driveUnassigned,
  initialTrailId,
  onConnectDrive,
  onRefreshQuota,
  onDataChanged,
  onNavigate,
}: RecorderViewProps) {
  const engine = useRecorderEngine();
  const [options, setOptions] = useState<CaptureOptions>({
    includeMic: true,
    includeSystemAudio: true,
    includeCamera: false,
  });
  const [titleInput, setTitleInput] = useState('Demonstração ERP');
  const [selectedTrailId, setSelectedTrailId] = useState<string>(initialTrailId ?? '');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    setSelectedTrailId(initialTrailId ?? '');
  }, [initialTrailId]);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);

  // Inline create trail modal
  const [newTrailModal, setNewTrailModal] = useState(false);
  const [newTrailTitle, setNewTrailTitle] = useState('');
  const [trailBusy, setTrailBusy] = useState(false);

  // Upload & post-save share state
  const clientId = getConfiguredGoogleClientId();
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [uploadSession, setUploadSession] = useState<ResumableSessionState | null>(null);
  const [uploadMsg, setUploadMsg] = useState<{
    kind: 'info' | 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [savedVideo, setSavedVideo] = useState<VideoRecord | null>(null);
  const [shareResult, setShareResult] = useState<ShareLinkResult | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const video = liveVideoRef.current;
    if (!video) return;
    if (engine.previewStream) {
      video.srcObject = engine.previewStream;
      void video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [engine.previewStream, engine.phase]);

  const handleDownload = () => {
    if (!engine.result) return;
    const anchor = document.createElement('a');
    anchor.href = engine.result.previewUrl;
    anchor.download = safeFileName(engine.result.title, engine.result.extension);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleCreateTrailInline = async () => {
    const name = newTrailTitle.trim();
    if (!name) return;
    let activeToken = getActiveAccessToken();
    let activeRoot = driveRoot;
    let activeConn = connection;
    if (!activeToken || !activeRoot || !activeConn) {
      const ctx = await onConnectDrive();
      if (!ctx) return;
      activeToken = ctx.accessToken;
      activeRoot = ctx.rootFolder;
      activeConn = ctx.connection ?? activeConn;
    }
    if (!activeToken || !activeRoot || !activeConn) {
      setUploadMsg({ kind: 'warn', text: 'Conecte o Google Drive para criar uma trilha.' });
      return;
    }
    setTrailBusy(true);
    try {
      const folder = await ensureTrailFolder(activeToken, activeRoot.id, name);
      const { trail } = await rekfyApi.createTrail({
        connectionId: activeConn.id,
        folderId: folder.id,
        title: folder.name,
      });
      await onDataChanged();
      setSelectedTrailId(trail.id);
      setNewTrailTitle('');
      setNewTrailModal(false);
      setUploadMsg({ kind: 'success', text: `Trilha "${trail.title}" criada no Google Drive.` });
    } catch (err) {
      setUploadMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha ao criar trilha.',
      });
    } finally {
      setTrailBusy(false);
    }
  };

  // Ensure resumable upload session URIs never linger in memory after leaving the view.
  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      setUploadSession(null);
    };
  }, []);

  useEffect(() => {
    if (!driveConnected) {
      setUploadSession(null);
    }
  }, [driveConnected]);

  const videoExceedsQuota = Boolean(
    engine.result &&
      driveQuota &&
      !driveQuota.unlimited &&
      driveQuota.availableBytes !== null &&
      engine.result.bytes > driveQuota.availableBytes,
  );

  const handleSaveToDrive = async (resumeExisting = false) => {
    if (!engine.result) return;
    if (!auth.authenticated) {
      setUploadMsg({
        kind: 'warn',
        text: 'Entre na sua conta Satortenet para salvar. Seu rascunho local ficará preservado.',
      });
      return;
    }
    let token = getActiveAccessToken();
    let activeUnassigned = driveUnassigned;
    let activeConn = connection;
    if (!driveConnected || !token || !activeUnassigned || !activeConn) {
      const ctx = await onConnectDrive();
      if (!ctx) return;
      token = ctx.accessToken;
      activeUnassigned = ctx.unassignedFolder;
      activeConn = ctx.connection ?? activeConn;
    }
    if (!token) return;

    const chosenTrail = trails.find((t) => t.id === selectedTrailId) ?? null;
    const targetFolderId = chosenTrail?.folder_id ?? activeUnassigned?.id;
    if (!targetFolderId || !activeConn) {
      setUploadMsg({
        kind: 'warn',
        text: 'Aguarde a vinculação da pasta Rekfy no Google Drive ou reconecte sua conta.',
      });
      return;
    }

    const abortCtrl = new AbortController();
    uploadAbortRef.current = abortCtrl;
    setIsUploading(true);
    setUploadMsg(null);

    try {
      let session = resumeExisting ? uploadSession : null;
      let startOffset = 0;

      if (session) {
        const status = await queryResumableOffset(session, abortCtrl.signal);
        if (status.completedFile) {
          const { video } = await rekfyApi.createVideo({
            connectionId: activeConn.id,
            trailId: chosenTrail?.id ?? null,
            providerFileId: status.completedFile.id,
            resourceKey: status.completedFile.resourceKey,
            webViewLink: status.completedFile.webViewLink,
            title: engine.result.title,
            mimeType: engine.result.mimeType,
            durationMs: engine.result.durationMs,
            sizeBytes: engine.result.bytes,
            idempotencyKey: engine.result.draftId,
          });
          setSavedVideo(video);
          setUploadPct(100);
          setUploadedBytes(engine.result.bytes);
          setUploadSession(null);
          await onDataChanged();
          setUploadMsg({
            kind: 'success',
            text: 'Vídeo confirmado no Google Drive e registrado em Meus vídeos (privado).',
          });
          setIsUploading(false);
          return;
        }
        startOffset = status.offset;
      } else {
        const fileName = safeFileName(engine.result.title, engine.result.extension);
        session = await initiateResumableUpload(token, {
          fileName,
          mimeType: engine.result.mimeType,
          totalBytes: engine.result.bytes,
          parentFolderId: targetFolderId,
          idempotencyKey: engine.result.draftId,
        });
        setUploadSession(session);
        setUploadPct(0);
        setUploadedBytes(0);
      }

      const file = await runResumableUpload(session, engine.result.blob, {
        startOffset,
        signal: abortCtrl.signal,
        onProgress: (p) => {
          setUploadPct(p.percent);
          setUploadedBytes(p.uploadedBytes);
        },
      });

      const { video } = await rekfyApi.createVideo({
        connectionId: activeConn.id,
        trailId: chosenTrail?.id ?? null,
        providerFileId: file.id,
        resourceKey: file.resourceKey,
        webViewLink: file.webViewLink,
        title: engine.result.title,
        mimeType: engine.result.mimeType,
        durationMs: engine.result.durationMs,
        sizeBytes: engine.result.bytes,
        idempotencyKey: engine.result.draftId,
      });

      setSavedVideo(video);
      setUploadSession(null);
      await Promise.all([onDataChanged(), onRefreshQuota()]);
      setUploadMsg({
        kind: 'success',
        text: 'Vídeo salvo no Drive! Você já pode copiar e enviar o link — o player embutido do Google costuma liberar a reprodução em ~30 s a 2 min.',
      });
    } catch (err) {
      if (abortCtrl.signal.aborted) {
        setUploadMsg({
          kind: 'warn',
          text: 'Envio cancelado. Sua gravação local continua preservada.',
        });
      } else {
        setUploadMsg({
          kind: 'error',
          text: `${err instanceof Error ? err.message : 'Falha no upload.'} Sua gravação local continua preservada.`,
        });
      }
    } finally {
      uploadAbortRef.current = null;
      setIsUploading(false);
    }
  };

  const handleQuickPublish = async (mode: 'anyone' | 'restricted') => {
    if (!savedVideo) return;
    setShareBusy(true);
    try {
      let effectiveMode = mode;
      let policyWarning = '';
      if (mode === 'anyone') {
        let activeToken = getActiveAccessToken();
        if (!activeToken) {
          const ctx = await onConnectDrive();
          if (!ctx) {
            setShareBusy(false);
            return;
          }
          activeToken = ctx.accessToken;
        }
        const perm = await publishDriveFile(activeToken, savedVideo.provider_file_id);
        if (!perm.ok) {
          effectiveMode = 'restricted';
          policyWarning = ` (${perm.message})`;
        }
      }
      const { share } = await rekfyApi.shareVideo(savedVideo.id, effectiveMode);
      setShareResult(share);
      await onDataChanged();
      setUploadMsg({
        kind: policyWarning ? 'warn' : 'success',
        text: `Link gerado${policyWarning}`,
      });
    } catch (err) {
      setUploadMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha ao publicar link.',
      });
    } finally {
      setShareBusy(false);
    }
  };

  const isCapturing =
    engine.phase === 'countdown' ||
    engine.phase === 'recording' ||
    engine.phase === 'paused' ||
    engine.phase === 'finalizing';

  return (
    <div className="rk-stack">
      <div className="rk-page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>{engine.phase === 'review' ? 'Revisar gravação' : 'Gravar tela'}</h1>
          <p className="rk-sub">
            {engine.phase === 'review'
              ? 'Confira o vídeo antes de baixar ou salvar no Google Drive.'
              : `Contagem regressiva de ${RECORDING_CONFIG.TIMING.COUNTDOWN_SECONDS} segundos somente após permitir a fonte.`}
          </p>
        </div>
      </div>

      {engine.phase === 'idle' && engine.recoverableDrafts.length > 0 && (
        <div className="rk-alert rk-alert--info">
          <strong>Rascunhos locais recuperáveis ({engine.recoverableDrafts.length})</strong>
          <div className="rk-stack" style={{ gap: 8 }}>
            {engine.recoverableDrafts.map((draft) => (
              <div key={draft.id} className="rk-between">
                <div>
                  <strong>{draft.title || 'Rascunho sem título'}</strong>
                  <span className="rk-small-muted" style={{ display: 'block' }}>
                    {formatClock(draft.durationMs)} · {formatBytes(draft.bytesWritten)} ·{' '}
                    {draft.backend.toUpperCase()}
                  </span>
                </div>
                <div className="rk-row">
                  <button
                    type="button"
                    className="rk-btn rk-btn--outline"
                    onClick={() => void engine.recoverDraft(draft)}
                  >
                    Recuperar
                  </button>
                  <button
                    type="button"
                    className="rk-btn rk-btn--danger"
                    onClick={() => void engine.removeRecoverableDraft(draft)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span>Descartar</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {engine.error && (
        <div className="rk-alert rk-alert--error" role="alert">
          <strong>{engine.error.userMessage}</strong>
          <div className="rk-between">
            <span className="rk-small-muted">Código: {engine.error.code}</span>
            <button type="button" className="rk-btn rk-btn--outline" onClick={engine.resetError}>
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      {engine.warnings.length > 0 && (
        <div className="rk-alert" role="status">
          {engine.warnings.map((w, idx) => (
            <div key={idx} className="rk-row">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      <div className="rk-grid">
        <div className="rk-stack">
          <div className="rk-preview-stage">
            {engine.phase === 'review' && engine.result ? (
              <video
                src={engine.result.previewUrl}
                controls
                playsInline
                aria-label="Revisão da gravação"
              />
            ) : isCapturing ? (
              <>
                <video ref={liveVideoRef} muted playsInline aria-label="Prévia da captura" />
                {engine.phase === 'countdown' && (
                  <div className="rk-countdown-overlay" role="status" aria-live="polite">
                    <div>
                      <div className="rk-countdown-number">{engine.countdown}</div>
                      <p>Preparando captura...</p>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="rk-preview-empty">
                <Monitor size={42} aria-hidden="true" />
                <strong>Selecione o que deseja gravar</strong>
                <span>
                  A contagem de 5 segundos inicia depois que o navegador confirmar sua permissão.
                </span>
              </div>
            )}
          </div>

          {engine.phase === 'countdown' && (
            <div className="rk-control-bar">
              <span className="rk-sub" style={{ marginTop: 0 }}>
                Iniciando em {engine.countdown}s
              </span>
              <button
                type="button"
                className="rk-btn rk-btn--outline"
                onClick={engine.cancelCountdown}
              >
                Cancelar contagem
              </button>
            </div>
          )}

          {(engine.phase === 'recording' || engine.phase === 'paused') && (
            <div className="rk-control-bar">
              <span className="rk-rec-pill">
                <span
                  className={`rk-rec-dot ${engine.phase === 'paused' ? 'rk-rec-dot--paused' : ''}`}
                />
                {engine.phase === 'paused' ? 'Pausado' : 'Gravando'}
              </span>
              <span className="rk-clock">{formatClock(engine.elapsedMs)}</span>
              <button type="button" className="rk-btn rk-btn--outline" onClick={engine.togglePause}>
                {engine.phase === 'paused' ? (
                  <>
                    <Play size={15} aria-hidden="true" />
                    <span>Retomar</span>
                  </>
                ) : (
                  <>
                    <Pause size={15} aria-hidden="true" />
                    <span>Pausar</span>
                  </>
                )}
              </button>
              <button type="button" className="rk-btn rk-btn--primary" onClick={engine.stopCapture}>
                <Square size={14} aria-hidden="true" />
                <span>Finalizar</span>
              </button>
            </div>
          )}

          {engine.phase === 'finalizing' && (
            <div className="rk-control-bar">
              <span>Finalizando arquivo e gravando duração no container...</span>
            </div>
          )}

          <div className="rk-card">
            <div className="rk-telemetry">
              <div className="rk-stat">
                <span>Armazenamento</span>
                <strong>{engine.telemetry.backend.toUpperCase()}</strong>
              </div>
              <div className="rk-stat">
                <span>Blocos</span>
                <strong>{engine.telemetry.chunksWritten}</strong>
              </div>
              <div className="rk-stat">
                <span>Tamanho</span>
                <strong>{formatBytes(engine.telemetry.bytesWritten)}</strong>
              </div>
              <div className="rk-stat">
                <span>Quota usada</span>
                <strong>{formatBytes(engine.telemetry.quotaUsageBytes)}</strong>
              </div>
            </div>
          </div>
        </div>

        <aside className="rk-card">
          {engine.phase === 'review' && engine.result ? (
            <>
              <h2>Salvar ou baixar</h2>
              <label className="rk-field">
                <span>Título</span>
                <input
                  className="rk-input"
                  type="text"
                  value={engine.result.title}
                  onChange={(e) => engine.updateTitle(e.target.value)}
                />
              </label>

              <div className="rk-meta-list">
                <div>
                  Duração: {formatClock(engine.result.durationMs)} · {formatBytes(engine.result.bytes)}
                </div>
                <div>
                  Formato: {engine.result.mimeType}
                  {engine.result.extension === 'webm'
                    ? ` · Seek gravado: ${engine.result.durationPatched ? 'Sim' : 'Não'}`
                    : ' · MP4 nativo'}
                </div>
              </div>

              {driveConnected && driveQuota && (
                <div
                  className={`rk-alert ${
                    videoExceedsQuota
                      ? 'rk-alert--error'
                      : (driveQuota.percentUsed ?? 0) >= 90
                        ? ''
                        : 'rk-alert--info'
                  }`}
                >
                  <div className="rk-between">
                    <strong>Espaço no Drive</strong>
                    <span>
                      {driveQuota.unlimited
                        ? `${formatBytes(driveQuota.usageBytes)} usados`
                        : `${formatBytes(driveQuota.availableBytes)} livres (${driveQuota.percentUsed}% usado)`}
                    </span>
                  </div>
                  {!driveQuota.unlimited && driveQuota.percentUsed !== null && (
                    <div className="rk-progress" aria-label="Uso do Google Drive">
                      <span
                        style={{
                          width: `${driveQuota.percentUsed}%`,
                          background: driveQuota.percentUsed >= 90 ? '#d9433d' : undefined,
                        }}
                      />
                    </div>
                  )}
                  {videoExceedsQuota && (
                    <span>
                      Este arquivo ({formatBytes(engine.result.bytes)}) é maior que o espaço livre
                      no seu Google Drive. Baixe localmente ou libere espaço antes de enviar.
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                className="rk-btn rk-btn--outline rk-btn--full"
                onClick={handleDownload}
              >
                <Download size={16} aria-hidden="true" />
                <span>Baixar sem cadastro</span>
              </button>

              {!savedVideo ? (
                <>
                  <label className="rk-field">
                    <span>Trilha no Google Drive</span>
                    <select
                      className="rk-select"
                      value={selectedTrailId}
                      onChange={(e) => setSelectedTrailId(e.target.value)}
                    >
                      <option value="">Sem trilha</option>
                      {trails.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  {auth.authenticated && (
                    <button
                      type="button"
                      className="rk-btn rk-btn--outline rk-btn--full"
                      onClick={() => setNewTrailModal(true)}
                    >
                      <FolderPlus size={15} aria-hidden="true" />
                      <span>Nova trilha</span>
                    </button>
                  )}

                  {(isUploading || uploadPct > 0) && (
                    <div className="rk-stack">
                      <div className="rk-between">
                        <span className="rk-small-muted">
                          {formatBytes(uploadedBytes)} / {formatBytes(engine.result.bytes)}
                        </span>
                        <strong>{uploadPct}%</strong>
                      </div>
                      <div className="rk-progress">
                        <span style={{ width: `${uploadPct}%` }} />
                      </div>
                    </div>
                  )}

                  {!auth.authenticated ? (
                    <a
                      className="rk-btn rk-btn--primary rk-btn--full"
                      href={rekfyApi.loginUrl('/gravar')}
                    >
                      <LogIn size={16} aria-hidden="true" />
                      <span>Entrar para salvar no Drive</span>
                    </a>
                  ) : !clientId ? (
                    <div className="rk-alert">VITE_GOOGLE_CLIENT_ID não configurado neste build.</div>
                  ) : isUploading ? (
                    <button
                      type="button"
                      className="rk-btn rk-btn--danger rk-btn--full"
                      onClick={() => uploadAbortRef.current?.abort()}
                    >
                      Cancelar envio
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="rk-btn rk-btn--primary rk-btn--full"
                        disabled={videoExceedsQuota}
                        onClick={() => void handleSaveToDrive(false)}
                      >
                        {driveConnected ? (
                          <CloudUpload size={16} aria-hidden="true" />
                        ) : (
                          <HardDrive size={16} aria-hidden="true" />
                        )}
                        <span>
                          {driveConnected
                            ? 'Salvar no Google Drive'
                            : 'Conectar Drive e salvar'}
                        </span>
                      </button>
                      {uploadSession && (
                        <button
                          type="button"
                          className="rk-btn rk-btn--outline rk-btn--full"
                          onClick={() => void handleSaveToDrive(true)}
                        >
                          <RefreshCw size={15} aria-hidden="true" />
                          <span>Retomar envio</span>
                        </button>
                      )}
                    </>
                  )}
                </>
              ) : (
                <div className="rk-stack">
                  <div className="rk-alert rk-alert--success">
                    <div className="rk-row">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <strong>Salvo no Google Drive</strong>
                    </div>
                  </div>
                  {shareResult ? (
                    <>
                      {shareResult.shareUrl && (
                        <input className="rk-input" readOnly value={shareResult.shareUrl} />
                      )}
                      <div className="rk-row">
                        {shareResult.shareUrl && (
                          <button
                            type="button"
                            className="rk-btn rk-btn--outline"
                            onClick={() => {
                              if (!shareResult.shareUrl) return;
                              void navigator.clipboard?.writeText(shareResult.shareUrl);
                              setCopied(true);
                            }}
                          >
                            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                            <span>{copied ? 'Copiado!' : 'Copiar'}</span>
                          </button>
                        )}
                        {shareResult.token && (
                          <button
                            type="button"
                            className="rk-btn rk-btn--primary"
                            onClick={() => onNavigate(`/v/${shareResult.token}`)}
                          >
                            <ExternalLink size={15} aria-hidden="true" />
                            <span>Abrir</span>
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="rk-btn rk-btn--primary rk-btn--full"
                      disabled={shareBusy}
                      onClick={() => void handleQuickPublish('anyone')}
                    >
                      <Share2 size={15} aria-hidden="true" />
                      <span>{shareBusy ? 'Publicando...' : 'Gerar link compartilhável'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="rk-btn rk-btn--outline rk-btn--full"
                    onClick={() => onNavigate('/videos')}
                  >
                    Ir para Meus vídeos
                  </button>
                </div>
              )}

              {uploadMsg && (
                <div
                  className={`rk-alert ${
                    uploadMsg.kind === 'error'
                      ? 'rk-alert--error'
                      : uploadMsg.kind === 'success'
                        ? 'rk-alert--success'
                        : uploadMsg.kind === 'info'
                          ? 'rk-alert--info'
                          : ''
                  }`}
                  role="status"
                >
                  {uploadMsg.text}
                </div>
              )}

              {confirmDiscard ? (
                <div className="rk-alert rk-alert--error">
                  <strong>Descartar esta gravação local?</strong>
                  <div className="rk-row">
                    <button
                      type="button"
                      className="rk-btn rk-btn--outline"
                      onClick={() => setConfirmDiscard(false)}
                    >
                      Manter
                    </button>
                    <button
                      type="button"
                      className="rk-btn rk-btn--danger"
                      onClick={() => {
                        setConfirmDiscard(false);
                        setSavedVideo(null);
                        setShareResult(null);
                        setUploadSession(null);
                        setUploadMsg(null);
                        void engine.discardResult();
                      }}
                    >
                      Confirmar descarte
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="rk-btn rk-btn--danger rk-btn--full"
                  onClick={() => setConfirmDiscard(true)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Descartar local</span>
                </button>
              )}
            </>
          ) : (
            <>
              <h2>Configurar captura</h2>
              <label className="rk-field">
                <span>Título padrão</span>
                <input
                  className="rk-input"
                  type="text"
                  value={titleInput}
                  disabled={isCapturing || engine.phase === 'requesting_permission'}
                  onChange={(e) => setTitleInput(e.target.value)}
                />
              </label>
              <div className="rk-toggle-list">
                <label className="rk-toggle-row">
                  <span className="rk-toggle-label">
                    <Mic size={16} aria-hidden="true" />
                    <span>
                      Microfone
                      <span className="rk-toggle-hint">Captura sua voz</span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    className="rk-switch"
                    checked={options.includeMic}
                    disabled={isCapturing}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeMic: e.target.checked }))
                    }
                  />
                </label>
                <label className="rk-toggle-row">
                  <span className="rk-toggle-label">
                    <Volume2 size={16} aria-hidden="true" />
                    <span>
                      Áudio do sistema / aba
                      <span className="rk-toggle-hint">Quando suportado pela fonte</span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    className="rk-switch"
                    checked={options.includeSystemAudio}
                    disabled={isCapturing}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeSystemAudio: e.target.checked }))
                    }
                  />
                </label>
                <label className="rk-toggle-row">
                  <span className="rk-toggle-label">
                    <Camera size={16} aria-hidden="true" />
                    <span>
                      Webcam (PiP circular)
                      <span className="rk-toggle-hint">Composição via canvas + worker</span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    className="rk-switch"
                    checked={options.includeCamera}
                    disabled={isCapturing}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, includeCamera: e.target.checked }))
                    }
                  />
                </label>
              </div>
              <button
                type="button"
                className="rk-btn rk-btn--primary rk-btn--full"
                disabled={isCapturing || engine.phase === 'requesting_permission'}
                onClick={() => void engine.startCapture(options, titleInput)}
              >
                <CircleDot size={16} aria-hidden="true" />
                <span>
                  {engine.phase === 'requesting_permission'
                    ? 'Aguardando permissão...'
                    : 'Iniciar gravação'}
                </span>
              </button>
              <p className="rk-sub">
                Nenhum vídeo sai do seu computador sem ação explícita.
              </p>
            </>
          )}
        </aside>
      </div>

      {newTrailModal && (
        <Modal
          title="Nova trilha"
          onClose={() => setNewTrailModal(false)}
          footer={
            <>
              <button
                type="button"
                className="rk-btn rk-btn--outline"
                onClick={() => setNewTrailModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                disabled={trailBusy || !newTrailTitle.trim()}
                onClick={() => void handleCreateTrailInline()}
              >
                {trailBusy ? 'Criando...' : 'Criar trilha'}
              </button>
            </>
          }
        >
          <label className="rk-field">
            <span>Nome da trilha</span>
            <input
              className="rk-input"
              type="text"
              placeholder="Ex.: Implantação ERP"
              value={newTrailTitle}
              onChange={(e) => setNewTrailTitle(e.target.value)}
            />
          </label>
          <p className="rk-sub">
            Criará a subpasta <strong>Meu Drive / Rekfy / {newTrailTitle || 'Nome da trilha'}</strong>.
          </p>
        </Modal>
      )}
    </div>
  );
}
