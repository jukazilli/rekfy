import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CircleDot,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FolderPlus,
  HardDrive,
  Lock,
  LogOut,
  Mic,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  Share2,
  Square,
  Trash2,
  Volume2,
  AlertTriangle,
} from 'lucide-react';
import {
  clearMemoryAuth,
  disconnectDriveAuth,
  ensureRootFolder,
  ensureTrailFolder,
  ensureUnassignedFolder,
  getActiveAccessToken,
  getConfiguredGoogleClientId,
  initiateResumableUpload,
  listTrailFolders,
  publishDriveFile,
  queryResumableOffset,
  requestDriveAccessToken,
  runResumableUpload,
  type DriveFolder,
  type ResumableSessionState,
  type ShareResult,
  type UploadedDriveFile,
} from './drive';
import { RECORDING_CONFIG, useRecorderEngine, type CaptureOptions } from './recorder';

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function safeFileName(title: string, extension: string): string {
  const cleaned = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  return `${cleaned || 'rekfy-gravacao'}.${extension}`;
}

type ActiveTab = 'recorder' | 'drive';

export function App() {
  const engine = useRecorderEngine();
  const [tab, setTab] = useState<ActiveTab>('recorder');

  const [options, setOptions] = useState<CaptureOptions>({
    includeMic: true,
    includeSystemAudio: true,
    includeCamera: false,
  });
  const [titleInput, setTitleInput] = useState('Demonstração ERP');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);

  // Google Drive validation state (token lives exclusively in memory inside gisAuth.ts)
  const clientId = getConfiguredGoogleClientId();
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveMessage, setDriveMessage] = useState<{
    kind: 'info' | 'success' | 'error' | 'warn';
    text: string;
  } | null>(null);
  const [rootFolder, setRootFolder] = useState<DriveFolder | null>(null);
  const [unassignedFolder, setUnassignedFolder] = useState<DriveFolder | null>(null);
  const [trailFolders, setTrailFolders] = useState<DriveFolder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [newTrailName, setNewTrailName] = useState('');

  // Resumable upload state
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSession, setUploadSession] = useState<ResumableSessionState | null>(null);
  const [uploadedFile, setUploadedFile] = useState<UploadedDriveFile | null>(null);
  const [shareResult, setShareResult] = useState<ShareResult | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<string | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/health')
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = (await res.json()) as { env?: string; db?: string; rekfyAppRole?: boolean };
        if (data.db === 'connected') {
          setBackendStatus(
            `${data.env ?? 'staging'} · Neon conectado${data.rekfyAppRole ? ' (RLS)' : ''}`,
          );
        }
      })
      .catch(() => {
        // Running Vite dev server without Worker API is expected locally.
      });
    return () => {
      active = false;
    };
  }, []);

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

  const ensureDriveFoldersLoaded = async (token: string) => {
    const root = await ensureRootFolder(token);
    const unassigned = await ensureUnassignedFolder(token, root.id);
    const all = await listTrailFolders(token, root.id);
    const trails = all.filter((f) => f.id !== unassigned.id);
    setRootFolder(root);
    setUnassignedFolder(unassigned);
    setTrailFolders(trails);
    setSelectedFolderId((prev) => prev || unassigned.id);
  };

  const handleConnectDrive = async () => {
    setDriveBusy(true);
    setDriveMessage(null);
    const res = await requestDriveAccessToken({ prompt: 'consent' });
    if (!res.ok) {
      setDriveConnected(false);
      setDriveMessage({ kind: 'error', text: res.message });
      setDriveBusy(false);
      return;
    }
    const token = getActiveAccessToken();
    if (!token) {
      setDriveBusy(false);
      return;
    }
    try {
      await ensureDriveFoldersLoaded(token);
      setDriveConnected(true);
      setDriveMessage({
        kind: 'success',
        text: 'Google Drive conectado (escopo mínimo drive.file, token apenas em memória). Pastas Rekfy e Sem trilha prontas.',
      });
    } catch (err) {
      clearMemoryAuth();
      setDriveConnected(false);
      setDriveMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao preparar pastas no Google Drive.',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDisconnectDrive = async () => {
    uploadAbortRef.current?.abort();
    await disconnectDriveAuth();
    setDriveConnected(false);
    setRootFolder(null);
    setUnassignedFolder(null);
    setTrailFolders([]);
    setSelectedFolderId('');
    setUploadSession(null);
    setDriveMessage({
      kind: 'info',
      text: 'Sessão Google desconectada. Seus arquivos e pastas no Drive permanecem intactos.',
    });
  };

  const handleCreateTrail = async () => {
    const token = getActiveAccessToken();
    if (!token || !rootFolder) {
      setDriveMessage({ kind: 'warn', text: 'Conecte o Google Drive antes de criar uma trilha.' });
      return;
    }
    const name = newTrailName.trim();
    if (!name) return;
    setDriveBusy(true);
    setDriveMessage(null);
    try {
      const folder = await ensureTrailFolder(token, rootFolder.id, name);
      setTrailFolders((prev) => (prev.some((f) => f.id === folder.id) ? prev : [...prev, folder]));
      setSelectedFolderId(folder.id);
      setNewTrailName('');
      setDriveMessage({
        kind: 'success',
        text: `Trilha pronta: Meu Drive / Rekfy / ${folder.name} (ID estável vinculado).`,
      });
    } catch (err) {
      setDriveMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha ao criar pasta da trilha.',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleUploadToDrive = async (resumeExisting = false) => {
    if (!engine.result) {
      setDriveMessage({ kind: 'warn', text: 'Grave um vídeo primeiro na aba Gravar & Revisar.' });
      return;
    }
    const token = getActiveAccessToken();
    if (!token) {
      setDriveConnected(false);
      setDriveMessage({
        kind: 'warn',
        text: 'Sua autorização temporária do Drive expirou ou não foi conectada. Reconecte sem perder a gravação local.',
      });
      return;
    }
    const targetFolderId = selectedFolderId || unassignedFolder?.id;
    if (!targetFolderId) {
      setDriveMessage({ kind: 'warn', text: 'Selecione uma pasta de destino.' });
      return;
    }

    const abortCtrl = new AbortController();
    uploadAbortRef.current = abortCtrl;
    setIsUploading(true);
    setShareResult(null);
    setDriveMessage(null);

    try {
      let session = resumeExisting ? uploadSession : null;
      let startOffset = 0;

      if (session) {
        const status = await queryResumableOffset(session, abortCtrl.signal);
        if (status.completedFile) {
          setUploadedFile(status.completedFile);
          setUploadPct(100);
          setUploadedBytes(engine.result.bytes);
          setUploadSession(null);
          setDriveMessage({
            kind: 'success',
            text: 'Envio já concluído no Google Drive. O vídeo permanece privado até publicação explícita.',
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
        onProgress: (progress) => {
          setUploadPct(progress.percent);
          setUploadedBytes(progress.uploadedBytes);
        },
      });

      setUploadedFile(file);
      setUploadSession(null);
      setDriveMessage({
        kind: 'success',
        text: 'Upload confirmado diretamente no Google Drive! Novo arquivo salvo como privado.',
      });
    } catch (err) {
      if (abortCtrl.signal.aborted) {
        setDriveMessage({
          kind: 'warn',
          text: 'Envio cancelado. Sua gravação local continua preservada e pode ser retomada.',
        });
      } else {
        setDriveMessage({
          kind: 'error',
          text: `${err instanceof Error ? err.message : 'Falha durante o upload.'} A gravação local continua preservada.`,
        });
      }
    } finally {
      uploadAbortRef.current = null;
      setIsUploading(false);
    }
  };

  const handlePublishFile = async () => {
    if (!uploadedFile) return;
    const token = getActiveAccessToken();
    if (!token) {
      setDriveMessage({ kind: 'warn', text: 'Reconecte o Google Drive para alterar a permissão.' });
      return;
    }
    setDriveBusy(true);
    try {
      const outcome = await publishDriveFile(token, uploadedFile.id);
      setShareResult(outcome);
      setDriveMessage({
        kind: outcome.ok ? 'success' : 'warn',
        text: outcome.message,
      });
    } catch (err) {
      setDriveMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha ao publicar permissão do arquivo.',
      });
    } finally {
      setDriveBusy(false);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyToast(`${label} copiado.`);
      setTimeout(() => setCopyToast(null), 2500);
    } catch {
      setCopyToast('Selecione e copie o endereço manualmente.');
    }
  };

  const isCapturing =
    engine.phase === 'countdown' ||
    engine.phase === 'recording' ||
    engine.phase === 'paused' ||
    engine.phase === 'finalizing';

  return (
    <div className="rk-shell">
      <header className="rk-header">
        <div className="rk-row">
          <div className="rk-brand" aria-label="Rekfy">
            <span className="rk-brand-mark" aria-hidden="true" />
            <span>
              rekfy<span className="rk-brand-dot">.</span>
            </span>
          </div>
          <span className="rk-badge">
            {backendStatus ?? 'Gate 1 · Motor real + Drive'}
          </span>
        </div>

        <nav className="rk-tabs" role="tablist" aria-label="Módulos de validação">
          <button
            type="button"
            role="tab"
            className="rk-tab"
            aria-selected={tab === 'recorder'}
            onClick={() => setTab('recorder')}
          >
            <CircleDot size={16} aria-hidden="true" />
            <span>Gravar &amp; Revisar</span>
          </button>
          <button
            type="button"
            role="tab"
            className="rk-tab"
            aria-selected={tab === 'drive'}
            onClick={() => setTab('drive')}
          >
            <HardDrive size={16} aria-hidden="true" />
            <span>Google Drive</span>
          </button>
        </nav>
      </header>

      <main className="rk-main">
        {tab === 'recorder' ? (
          <>
            <div className="rk-page-head">
              <div>
                <h1>Gravação local (ScreenREC seletivo)</h1>
                <p className="rk-sub">
                  Contagem de {RECORDING_CONFIG.TIMING.COUNTDOWN_SECONDS} segundos após permissão,
                  persistência progressiva e correção de duração WebM no navegador.
                </p>
              </div>
            </div>

            {engine.phase === 'idle' && engine.recoverableDrafts.length > 0 && (
              <div className="rk-alert rk-alert--info" style={{ marginBottom: 16 }}>
                <div className="rk-between">
                  <strong>
                    Rascunho local recuperável ({engine.recoverableDrafts.length})
                  </strong>
                  <div className="rk-row">
                    {engine.recoverableDrafts[0] && (
                      <>
                        <button
                          type="button"
                          className="rk-btn rk-btn--outline"
                          onClick={() => void engine.recoverDraft(engine.recoverableDrafts[0]!)}
                        >
                          Recuperar último ({formatBytes(engine.recoverableDrafts[0].bytesWritten)})
                        </button>
                        <button
                          type="button"
                          className="rk-btn rk-btn--danger"
                          onClick={() =>
                            void engine.removeRecoverableDraft(engine.recoverableDrafts[0]!)
                          }
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          <span>Descartar</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {engine.error && (
              <div className="rk-alert rk-alert--error" role="alert" style={{ marginBottom: 16 }}>
                <strong>{engine.error.userMessage}</strong>
                <div className="rk-between">
                  <span className="rk-sub">Código: {engine.error.code}</span>
                  <button type="button" className="rk-btn rk-btn--outline" onClick={engine.resetError}>
                    Tentar novamente
                  </button>
                </div>
              </div>
            )}

            {engine.warnings.length > 0 && (
              <div className="rk-alert" role="status" style={{ marginBottom: 16 }}>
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
                      <video
                        ref={liveVideoRef}
                        muted
                        playsInline
                        aria-label="Prévia da captura"
                      />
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
                        A contagem de 5 segundos só inicia depois que o navegador confirmar sua
                        permissão de tela.
                      </span>
                    </div>
                  )}
                </div>

                {engine.phase === 'countdown' && (
                  <div className="rk-control-bar">
                    <span className="rk-sub">Iniciando em {engine.countdown}s</span>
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
                    <button
                      type="button"
                      className="rk-btn rk-btn--outline"
                      onClick={engine.togglePause}
                    >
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
                    <button
                      type="button"
                      className="rk-btn rk-btn--primary"
                      onClick={engine.stopCapture}
                    >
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
                  <h2>Telemetria de persistência local</h2>
                  <div className="rk-telemetry">
                    <div className="rk-stat">
                      <span>Armazenamento</span>
                      <strong>{engine.telemetry.backend.toUpperCase()}</strong>
                    </div>
                    <div className="rk-stat">
                      <span>Blocos salvos</span>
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
                  {engine.activeMimeType && (
                    <p className="rk-sub">Codec ativo: {engine.activeMimeType}</p>
                  )}
                </div>
              </div>

              <aside className="rk-card">
                {engine.phase === 'review' && engine.result ? (
                  <>
                    <h2>Revisar gravação</h2>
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
                      <div>Duração medida: {formatClock(engine.result.durationMs)}</div>
                      <div>Tamanho final: {formatBytes(engine.result.bytes)}</div>
                      <div>Formato: {engine.result.mimeType}</div>
                      <div>
                        Duração WebM gravada no cabeçalho:{' '}
                        <strong>{engine.result.durationPatched ? 'Sim' : 'Não aplicável'}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="rk-btn rk-btn--outline rk-btn--full"
                      onClick={handleDownload}
                    >
                      <Download size={16} aria-hidden="true" />
                      <span>Baixar arquivo local</span>
                    </button>
                    <button
                      type="button"
                      className="rk-btn rk-btn--primary rk-btn--full"
                      onClick={() => setTab('drive')}
                    >
                      <CloudUpload size={16} aria-hidden="true" />
                      <span>Validar envio ao Google Drive</span>
                    </button>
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
                              setUploadedFile(null);
                              setShareResult(null);
                              setUploadSession(null);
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
                        <span>Descartar gravação</span>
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
                            setOptions((prev) => ({
                              ...prev,
                              includeSystemAudio: e.target.checked,
                            }))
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
                      Sem login obrigatório para gravar ou baixar localmente. Nenhum arquivo sai do
                      seu computador sem ação explícita.
                    </p>
                  </>
                )}
              </aside>
            </div>
          </>
        ) : (
          <>
            <div className="rk-page-head">
              <div>
                <h1>Validação real do Google Drive</h1>
                <p className="rk-sub">
                  Upload direto navegador → Drive (escopo mínimo <code>drive.file</code>), estrutura
                  <code> Meu Drive / Rekfy / &lt;trilha&gt;</code> e teste de embed.
                </p>
              </div>
              {driveConnected ? (
                <button
                  type="button"
                  className="rk-btn rk-btn--outline"
                  onClick={() => void handleDisconnectDrive()}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>Desconectar Google</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="rk-btn rk-btn--primary"
                  disabled={driveBusy}
                  onClick={() => void handleConnectDrive()}
                >
                  <HardDrive size={16} aria-hidden="true" />
                  <span>{driveBusy ? 'Conectando...' : 'Conectar Google Drive'}</span>
                </button>
              )}
            </div>

            {!clientId && (
              <div className="rk-alert" style={{ marginBottom: 16 }}>
                <strong>Falta configurar VITE_GOOGLE_CLIENT_ID no build</strong>
                <span>
                  Crie um Client ID Web no Google Cloud Console com esta origem autorizada (
                  <code>{typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'}</code>
                  ), salve em <code>.env.local</code> e execute novo build/deploy.
                </span>
              </div>
            )}

            {driveMessage && (
              <div
                className={`rk-alert ${
                  driveMessage.kind === 'error'
                    ? 'rk-alert--error'
                    : driveMessage.kind === 'success'
                      ? 'rk-alert--success'
                      : driveMessage.kind === 'info'
                        ? 'rk-alert--info'
                        : ''
                }`}
                role="status"
                style={{ marginBottom: 16 }}
              >
                {driveMessage.text}
              </div>
            )}

            <div className="rk-grid">
              <div className="rk-stack">
                <div className="rk-card">
                  <h2>1. Destino no Google Drive</h2>
                  {rootFolder ? (
                    <>
                      <div className="rk-meta-list">
                        <div>
                          Pasta raiz: <strong>Meu Drive / {rootFolder.name}</strong> (ID:{' '}
                          {rootFolder.id})
                        </div>
                      </div>
                      <label className="rk-field">
                        <span>Trilha de destino</span>
                        <select
                          className="rk-select"
                          value={selectedFolderId}
                          onChange={(e) => setSelectedFolderId(e.target.value)}
                        >
                          {unassignedFolder && (
                            <option value={unassignedFolder.id}>Sem trilha</option>
                          )}
                          {trailFolders.map((folder) => (
                            <option key={folder.id} value={folder.id}>
                              {folder.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="rk-row">
                        <input
                          className="rk-input"
                          style={{ flex: 1, minWidth: 180 }}
                          type="text"
                          placeholder="Nome da nova trilha"
                          value={newTrailName}
                          onChange={(e) => setNewTrailName(e.target.value)}
                        />
                        <button
                          type="button"
                          className="rk-btn rk-btn--outline"
                          disabled={driveBusy || !newTrailName.trim()}
                          onClick={() => void handleCreateTrail()}
                        >
                          <FolderPlus size={15} aria-hidden="true" />
                          <span>Criar trilha</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="rk-sub">
                      Conecte uma conta Google (pessoal ou Workspace) para localizar ou criar a
                      pasta <strong>Rekfy</strong> e a subpasta <strong>Sem trilha</strong>.
                    </p>
                  )}
                </div>

                <div className="rk-card">
                  <h2>2. Upload retomável direto ao Drive</h2>
                  {engine.result ? (
                    <>
                      <div className="rk-meta-list">
                        <div>
                          Arquivo local: <strong>{safeFileName(engine.result.title, engine.result.extension)}</strong> (
                          {formatBytes(engine.result.bytes)})
                        </div>
                      </div>
                      {(isUploading || uploadPct > 0) && (
                        <div className="rk-stack">
                          <div className="rk-between">
                            <span className="rk-sub">
                              {formatBytes(uploadedBytes)} / {formatBytes(engine.result.bytes)}
                            </span>
                            <strong>{uploadPct}%</strong>
                          </div>
                          <div className="rk-progress" aria-label="Progresso do upload">
                            <span style={{ width: `${uploadPct}%` }} />
                          </div>
                        </div>
                      )}
                      <div className="rk-row">
                        {isUploading ? (
                          <button
                            type="button"
                            className="rk-btn rk-btn--danger"
                            onClick={() => uploadAbortRef.current?.abort()}
                          >
                            Cancelar envio
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="rk-btn rk-btn--primary"
                              disabled={!driveConnected}
                              onClick={() => void handleUploadToDrive(false)}
                            >
                              <CloudUpload size={16} aria-hidden="true" />
                              <span>Enviar ao Google Drive</span>
                            </button>
                            {uploadSession && (
                              <button
                                type="button"
                                className="rk-btn rk-btn--outline"
                                disabled={!driveConnected}
                                onClick={() => void handleUploadToDrive(true)}
                              >
                                <RefreshCw size={15} aria-hidden="true" />
                                <span>Retomar envio</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="rk-sub">
                      Nenhuma gravação pronta ainda. Volte à aba{' '}
                      <strong>Gravar &amp; Revisar</strong> para capturar um vídeo de teste.
                    </p>
                  )}
                </div>

                {uploadedFile && (
                  <div className="rk-card">
                    <div className="rk-between">
                      <h2>3. Embed `/preview` e fallback</h2>
                      <CheckCircle2 size={18} color="#087968" aria-hidden="true" />
                    </div>
                    <iframe
                      className="rk-embed-frame"
                      src={uploadedFile.embedUrl}
                      title={uploadedFile.name}
                      allow="autoplay; fullscreen"
                    />
                    <div className="rk-row">
                      <a
                        className="rk-btn rk-btn--outline"
                        href={uploadedFile.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink size={15} aria-hidden="true" />
                        <span>Abrir no Google Drive</span>
                      </a>
                      <button
                        type="button"
                        className="rk-btn rk-btn--outline"
                        onClick={() => void handleCopy(uploadedFile.embedUrl, 'Link embed')}
                      >
                        <Copy size={15} aria-hidden="true" />
                        <span>Copiar link embed</span>
                      </button>
                    </div>
                    <p className="rk-sub">
                      Vídeos recém-enviados podem levar de alguns segundos a minutos para o Google
                      concluir o processamento do player embutido.
                    </p>
                  </div>
                )}
              </div>

              <aside className="rk-card">
                <h2>Publicação por arquivo</h2>
                {uploadedFile ? (
                  <>
                    <div className="rk-meta-list">
                      <div>
                        <strong>{uploadedFile.name}</strong>
                      </div>
                      <div>File ID: {uploadedFile.id}</div>
                      {uploadedFile.resourceKey && (
                        <div>Resource Key: {uploadedFile.resourceKey}</div>
                      )}
                    </div>
                    <div className="rk-alert rk-alert--info">
                      <div className="rk-row">
                        <Lock size={15} aria-hidden="true" />
                        <span>
                          {shareResult?.ok
                            ? 'Compartilhamento por link ativado (leitor).'
                            : 'Privado por padrão até você clicar em publicar.'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="rk-btn rk-btn--primary rk-btn--full"
                      disabled={driveBusy || !driveConnected}
                      onClick={() => void handlePublishFile()}
                    >
                      <Share2 size={16} aria-hidden="true" />
                      <span>Publicar somente este arquivo (Leitor)</span>
                    </button>
                    <p className="rk-sub">
                      Aplica <code>anyone / reader / allowFileDiscovery=false</code> apenas neste
                      vídeo — nunca na pasta inteira. Teste o link em uma aba anônima.
                    </p>
                    {copyToast && (
                      <div className="rk-alert rk-alert--success" role="status">
                        {copyToast}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="rk-sub">
                    Após o upload ser confirmado pelo Google Drive, você poderá testar a publicação
                    individual e a incorporação do player aqui.
                  </p>
                )}
              </aside>
            </div>
          </>
        )}
      </main>

      <footer className="rk-footer">
        Ambiente local de validação Gate 1 · Nenhum vídeo é enviado aos servidores da Rekfy.
      </footer>
    </div>
  );
}
