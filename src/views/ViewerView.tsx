import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import {
  rekfyApi,
  type AuthState,
  type PublicTrailPayload,
  type PublicVideoPayload,
} from '../api/rekfyApi';
import { formatClock } from '../utils/format';
import { ViewerLayout } from '../components/Layout';

interface ViewerViewProps {
  readonly kind: 'video' | 'trail' | 'saved';
  readonly token: string;
  readonly auth: AuthState;
  readonly onNavigate: (path: string) => void;
}

export function ViewerView({ kind, token, auth, onNavigate }: ViewerViewProps) {
  const [loading, setLoading] = useState(true);
  const [resolvedKind, setResolvedKind] = useState<'video' | 'trail'>(
    kind === 'trail' ? 'trail' : 'video',
  );
  const [videoData, setVideoData] = useState<PublicVideoPayload | null>(null);
  const [trailData, setTrailData] = useState<PublicTrailPayload | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [iframeNonce, setIframeNonce] = useState(0);
  const [notFound, setNotFound] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  const currentPath =
    kind === 'saved'
      ? `/biblioteca/assistir/${token}`
      : `/${kind === 'trail' ? 't' : 'v'}/${token}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setVideoData(null);
    setTrailData(null);
    setActiveIndex(0);
    setSaveNotice(null);

    const load = async () => {
      try {
        if (kind === 'saved') {
          const resolved = await rekfyApi.resolveSavedLibraryItem(token);
          if (!active) return;
          setResolvedKind(resolved.kind);
          if (resolved.kind === 'video') {
            setVideoData(resolved.video);
          } else {
            setTrailData(resolved.trail);
          }
        } else if (kind === 'video') {
          const { video } = await rekfyApi.getPublicVideo(token);
          if (active) {
            setResolvedKind('video');
            setVideoData(video);
          }
        } else {
          const { trail } = await rekfyApi.getPublicTrail(token);
          if (active) {
            setResolvedKind('trail');
            setTrailData(trail);
          }
        }
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [kind, token]);

  const effectiveKind = kind === 'saved' ? resolvedKind : kind;

  const handleSave = async () => {
    if (kind === 'saved') return;
    if (!auth.authenticated) {
      window.location.href = rekfyApi.loginUrl(currentPath);
      return;
    }
    setSaving(true);
    setSaveNotice(null);
    try {
      await rekfyApi.saveToLibrary({ kind, token });
      setSaveNotice({
        kind: 'success',
        text:
          kind === 'trail'
            ? 'Trilha salva na sua biblioteca pessoal.'
            : 'Vídeo salvo na sua biblioteca pessoal.',
      });
    } catch (err) {
      setSaveNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível salvar referência.',
      });
    } finally {
      setSaving(false);
    }
  };

  const lessons = trailData?.videos ?? [];
  const activeLesson = lessons[activeIndex] ?? null;
  const currentEmbedUrl = effectiveKind === 'video' ? videoData?.embedUrl : activeLesson?.embedUrl;
  const currentFallbackUrl =
    effectiveKind === 'video' ? videoData?.webViewLink : activeLesson?.webViewLink;
  const currentTitle = effectiveKind === 'video' ? videoData?.title : activeLesson?.title;
  const isRestricted =
    (effectiveKind === 'video' ? videoData?.accessMode : trailData?.accessMode) === 'restricted';

  return (
    <ViewerLayout
      auth={auth}
      saveLabel={
        kind === 'saved'
          ? 'Salvo na biblioteca'
          : effectiveKind === 'trail'
            ? 'Salvar trilha'
            : 'Salvar vídeo'
      }
      saving={saving}
      saveDisabled={kind === 'saved' || loading || notFound}
      currentPath={currentPath}
      onSave={() => void handleSave()}
      onNavigate={onNavigate}
    >
      {loading ? (
        <div className="rk-empty">
          <p>Carregando player...</p>
        </div>
      ) : notFound ? (
        <div className="rk-empty">
          <h1>Link indisponível</h1>
          <p>
            Este link foi desativado, não existe ou o conteúdo não está mais publicado. Solicite
            um novo link ao responsável.
          </p>
          <button
            type="button"
            className="rk-btn rk-btn--outline"
            onClick={() => onNavigate(kind === 'saved' ? '/biblioteca' : '/')}
          >
            {kind === 'saved' ? 'Voltar para biblioteca' : 'Ir para a Rekfy'}
          </button>
        </div>
      ) : (
        <div className="rk-stack" style={{ gap: 18 }}>
          <div>
            <h1 className="rk-viewer-title">
              {effectiveKind === 'trail' ? trailData?.title : videoData?.title}
            </h1>
            <p className="rk-sub">
              {effectiveKind === 'trail'
                ? `${lessons.length} aula(s) · Hospedado no Google Drive`
                : 'Vídeo compartilhado · Hospedado no Google Drive'}
            </p>
          </div>

          {saveNotice && (
            <div
              className={`rk-alert ${saveNotice.kind === 'error' ? 'rk-alert--error' : 'rk-alert--success'}`}
              role="status"
            >
              {saveNotice.text}
            </div>
          )}

          {isRestricted && (
            <div className="rk-alert">
              Este conteúdo está configurado como restrito no Google Drive. Caso o player peça
              permissão, use <strong>Abrir no Google Drive</strong> para solicitar acesso.
            </div>
          )}

          <div
            className={`rk-player-layout ${
              expanded || effectiveKind === 'video' ? 'rk-player-layout--expanded' : ''
            }`}
          >
            <div className="rk-stack">
              {currentEmbedUrl ? (
                <iframe
                  key={`${currentEmbedUrl}#${iframeNonce}`}
                  className="rk-embed-frame"
                  src={currentEmbedUrl}
                  title={currentTitle || 'Vídeo Rekfy'}
                  referrerPolicy="no-referrer"
                  allow="autoplay; fullscreen"
                />
              ) : (
                <div className="rk-empty">
                  <p>Nenhuma aula publicada nesta trilha.</p>
                </div>
              )}

              <div className="rk-between">
                <div>
                  <h2 style={{ fontSize: 18 }}>{currentTitle}</h2>
                  {effectiveKind === 'trail' && lessons.length > 0 && (
                    <p className="rk-sub">
                      Aula {activeIndex + 1} de {lessons.length}
                      {activeLesson?.durationMs ? ` · ${formatClock(activeLesson.durationMs)}` : ''}
                    </p>
                  )}
                </div>

                <div className="rk-row">
                  {currentEmbedUrl && (
                    <button
                      type="button"
                      className="rk-btn rk-btn--outline"
                      onClick={() => setIframeNonce((n) => n + 1)}
                    >
                      <RefreshCw size={15} aria-hidden="true" />
                      <span>Recarregar player</span>
                    </button>
                  )}
                  {currentFallbackUrl && (
                    <a
                      className="rk-btn rk-btn--outline"
                      href={currentFallbackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink size={15} aria-hidden="true" />
                      <span>Abrir no Google Drive</span>
                    </a>
                  )}
                  {effectiveKind === 'trail' && lessons.length > 1 && (
                    <button
                      type="button"
                      className="rk-icon-btn"
                      aria-label={expanded ? 'Mostrar lista de aulas' : 'Modo teatro'}
                      onClick={() => setExpanded((prev) => !prev)}
                    >
                      {expanded ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
                    </button>
                  )}
                </div>
              </div>

              {effectiveKind === 'trail' && lessons.length > 1 && (
                <div className="rk-between">
                  <button
                    type="button"
                    className="rk-btn rk-btn--outline"
                    disabled={activeIndex <= 0}
                    onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  >
                    <ArrowLeft size={15} aria-hidden="true" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    className="rk-btn rk-btn--primary"
                    disabled={activeIndex >= lessons.length - 1}
                    onClick={() => setActiveIndex((i) => Math.min(lessons.length - 1, i + 1))}
                  >
                    <span>Próxima aula</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              )}

              <p className="rk-small-muted">
                Se o vídeo acabou de ser enviado, o player embutido do Google Drive costuma levar
                entre 30 segundos e 2 minutos para liberar a reprodução. Use{' '}
                <strong>Recarregar player</strong> ou <strong>Abrir no Google Drive</strong>.
              </p>
            </div>

            {effectiveKind === 'trail' && !expanded && (
              <aside className="rk-lesson-list" aria-label="Aulas nesta trilha">
                <div className="rk-lesson-head">
                  <strong>Nesta trilha</strong>
                  <span className="rk-small-muted">
                    {activeIndex + 1} / {lessons.length}
                  </span>
                </div>
                {lessons.map((lesson, idx) => (
                  <button
                    key={lesson.id}
                    type="button"
                    className={`rk-lesson-item ${idx === activeIndex ? 'rk-lesson-item--active' : ''}`}
                    aria-current={idx === activeIndex ? 'true' : undefined}
                    onClick={() => setActiveIndex(idx)}
                  >
                    <span className="rk-lesson-index">{idx + 1}</span>
                    <span className="rk-lesson-body">
                      <strong>{lesson.title}</strong>
                      <small>{lesson.durationMs > 0 ? formatClock(lesson.durationMs) : '—'}</small>
                    </span>
                  </button>
                ))}
              </aside>
            )}
          </div>
        </div>
      )}
    </ViewerLayout>
  );
}
