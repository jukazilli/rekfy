import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  rekfyApi,
  type AuthState,
  type DriveConnectionRecord,
  type LibraryPlaylist,
  type TrailRecord,
  type VideoRecord,
} from './api/rekfyApi';
import type { DriveFolder, DriveStorageQuota } from './drive';
import type { DriveSessionContext } from './types/driveSession';
import { PublicLayout, WorkspaceLayout } from './components/Layout';
import { LandingView } from './views/LandingView';

const WorkspaceHomeView = lazy(() =>
  import('./views/WorkspaceHomeView').then((m) => ({ default: m.WorkspaceHomeView })),
);
const RecorderView = lazy(() =>
  import('./views/RecorderView').then((m) => ({ default: m.RecorderView })),
);
const VideosView = lazy(() =>
  import('./views/VideosView').then((m) => ({ default: m.VideosView })),
);
const TrailsView = lazy(() =>
  import('./views/TrailsView').then((m) => ({ default: m.TrailsView })),
);
const TrailDetailView = lazy(() =>
  import('./views/TrailDetailView').then((m) => ({ default: m.TrailDetailView })),
);
const ViewerView = lazy(() =>
  import('./views/ViewerView').then((m) => ({ default: m.ViewerView })),
);
const LibraryView = lazy(() =>
  import('./views/LibraryView').then((m) => ({ default: m.LibraryView })),
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((m) => ({ default: m.SettingsView })),
);

const ANON_AUTH: AuthState = { authenticated: false, user: null, ssoBound: false };

function RouteFallback() {
  return (
    <div className="rk-empty">
      <p>Carregando...</p>
    </div>
  );
}

export function App() {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [auth, setAuth] = useState<AuthState>(ANON_AUTH);
  const [backendBadge, setBackendBadge] = useState<string | null>(null);

  const [connection, setConnection] = useState<DriveConnectionRecord | null>(null);
  const [trails, setTrails] = useState<TrailRecord[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [playlists, setPlaylists] = useState<LibraryPlaylist[]>([]);

  const [driveConnected, setDriveConnected] = useState(false);
  const [driveAccountRef, setDriveAccountRef] = useState<string | null>(null);
  const [driveEmail, setDriveEmail] = useState<string | null>(null);
  const [driveQuota, setDriveQuota] = useState<DriveStorageQuota | null>(null);
  const [driveRoot, setDriveRoot] = useState<DriveFolder | null>(null);
  const [driveUnassigned, setDriveUnassigned] = useState<DriveFolder | null>(null);
  const [recorderTrailId, setRecorderTrailId] = useState<string | null>(null);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPath(nextPath);
    setRecorderTrailId(null);
    setGlobalNotice(null);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [connRes, trRes, vidRes, libRes] = await Promise.all([
        rekfyApi.listConnections(),
        rekfyApi.listTrails(),
        rekfyApi.listVideos(),
        rekfyApi.getLibrary(),
      ]);
      setConnection(connRes.connections[0] ?? null);
      setTrails(trRes.trails);
      setVideos(vidRes.videos);
      setPlaylists(libRes.playlists);
    } catch {
      // Keep UI usable when offline or unauthenticated.
    }
  }, []);

  useEffect(() => {
    let active = true;
    void rekfyApi
      .health()
      .then((h) => {
        if (!active) return;
        if (h.db === 'connected') {
          setBackendBadge(`${h.env} · Neon${h.rekfyAppRole ? ' RLS' : ''}`);
        }
      })
      .catch(() => {});

    void rekfyApi
      .authMe()
      .then(async (state) => {
        if (!active) return;
        setAuth(state);
        if (state.authenticated) {
          await loadWorkspaceData();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  const refreshDriveQuota = useCallback(async () => {
    const { getActiveAccessToken, getGoogleDriveAbout } = await import('./drive');
    const token = getActiveAccessToken();
    if (!token) return;
    try {
      const about = await getGoogleDriveAbout(token);
      setDriveQuota(about.quota);
      setDriveEmail(about.email);
    } catch {
      // Keep last known quota without blocking the UI.
    }
  }, []);

  const handleConnectDrive = useCallback(async (): Promise<DriveSessionContext | null> => {
    setGlobalNotice(null);
    const {
      clearMemoryAuth,
      ensureRootFolder,
      ensureUnassignedFolder,
      getActiveAccessToken,
      getGoogleDriveAbout,
      requestDriveAccessToken,
    } = await import('./drive');

    const res = await requestDriveAccessToken({ prompt: 'consent' });
    if (!res.ok) {
      setDriveConnected(false);
      setDriveQuota(null);
      setGlobalNotice(res.message);
      return null;
    }
    const token = getActiveAccessToken();
    if (!token) return null;
    try {
      const about = await getGoogleDriveAbout(token);
      // Guard against Google account switch: reset cached folder refs before reloading.
      if (driveAccountRef && driveAccountRef !== about.accountRef) {
        setDriveRoot(null);
        setDriveUnassigned(null);
        setConnection(null);
      }
      const root = await ensureRootFolder(token);
      const unassigned = await ensureUnassignedFolder(token, root.id);
      setDriveAccountRef(about.accountRef);
      setDriveEmail(about.email);
      setDriveQuota(about.quota);
      setDriveRoot(root);
      setDriveUnassigned(unassigned);
      setDriveConnected(true);
      let savedConnection: DriveConnectionRecord | null = null;
      if (auth.authenticated) {
        const { connection: saved } = await rekfyApi.upsertConnection({
          googleAccountRef: about.accountRef,
          rootFolderId: root.id,
          unassignedFolderId: unassigned.id,
        });
        savedConnection = saved;
        setConnection(saved);
        await loadWorkspaceData();
      }
      return {
        accessToken: token,
        rootFolder: root,
        unassignedFolder: unassigned,
        connection: savedConnection,
      };
    } catch (err) {
      clearMemoryAuth();
      setDriveConnected(false);
      setDriveQuota(null);
      setGlobalNotice(
        err instanceof Error ? err.message : 'Erro ao vincular pastas no Google Drive.',
      );
      return null;
    }
  }, [auth.authenticated, driveAccountRef, loadWorkspaceData]);

  const handleDisconnectDrive = useCallback(async () => {
    const { disconnectDriveAuth } = await import('./drive');
    await disconnectDriveAuth();
    setDriveConnected(false);
    setDriveAccountRef(null);
    setDriveEmail(null);
    setDriveQuota(null);
    setDriveRoot(null);
    setDriveUnassigned(null);
  }, []);

  const handleLogout = useCallback(async () => {
    await rekfyApi.logout().catch(() => {});
    await handleDisconnectDrive();
    setAuth(ANON_AUTH);
    setConnection(null);
    setTrails([]);
    setVideos([]);
    setPlaylists([]);
    navigate('/');
  }, [handleDisconnectDrive, navigate]);

  // Public share viewer routes (/v/:token and /t/:token)
  const viewerVideoMatch = /^\/v\/([^/]+)$/.exec(path);
  if (viewerVideoMatch) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <ViewerView
          kind="video"
          token={decodeURIComponent(viewerVideoMatch[1] ?? '')}
          auth={auth}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }
  const viewerTrailMatch = /^\/t\/([^/]+)$/.exec(path);
  if (viewerTrailMatch) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <ViewerView
          kind="trail"
          token={decodeURIComponent(viewerTrailMatch[1] ?? '')}
          auth={auth}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }
  const savedLibraryMatch = /^\/biblioteca\/assistir\/([^/]+)$/.exec(path);
  if (savedLibraryMatch) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <ViewerView
          kind="saved"
          token={decodeURIComponent(savedLibraryMatch[1] ?? '')}
          auth={auth}
          onNavigate={navigate}
        />
      </Suspense>
    );
  }

  // Public landing
  if (path === '/') {
    return (
      <PublicLayout auth={auth} headerVariant="dark" currentPath="/" fullBleed onNavigate={navigate}>
        <LandingView onNavigate={navigate} />
      </PublicLayout>
    );
  }

  // Fallback for SPA navigation to /blog when running local Vite dev
  if (path === '/blog' || path.startsWith('/blog/')) {
    return (
      <PublicLayout auth={auth} headerVariant="dark" currentPath="/blog" fullBleed onNavigate={navigate}>
        <section className="rk-blog-soon">
          <div className="rk-pub-wrap rk-blog-soon__in">
            <span className="rk-eyebrow rk-eyebrow--dark">Blog Rekfy</span>
            <h1>Guias práticos sobre suporte técnico, implantação e treinamentos em vídeo</h1>
            <p>
              Em produção, esta rota é servida diretamente pelo Worker SSR estilo BBC conectado ao
              ecossistema Satortenet.
            </p>
            <div className="rk-row" style={{ justifyContent: 'center', marginTop: 8 }}>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                onClick={() => navigate('/gravar')}
              >
                <span>Começar a gravar tela</span>
              </button>
              <a
                className="rk-btn rk-btn--ghost-dark"
                href="https://satortenet.com"
                rel="noopener noreferrer"
              >
                <span>Conhecer ferramentas Satortenet</span>
              </a>
            </div>
          </div>
        </section>
      </PublicLayout>
    );
  }

  const trailDetailMatch = /^\/trilhas\/([^/]+)$/.exec(path);

  let content;

  if (path === '/inicio') {
    content = (
      <WorkspaceHomeView auth={auth} trails={trails} videos={videos} onNavigate={navigate} />
    );
  } else if (path === '/gravar') {
    content = (
      <RecorderView
        auth={auth}
        connection={connection}
        trails={trails}
        driveConnected={driveConnected}
        driveQuota={driveQuota}
        driveRoot={driveRoot}
        driveUnassigned={driveUnassigned}
        initialTrailId={recorderTrailId}
        onConnectDrive={handleConnectDrive}
        onRefreshQuota={refreshDriveQuota}
        onDataChanged={loadWorkspaceData}
        onNavigate={navigate}
      />
    );
  } else if (path === '/videos') {
    content = (
      <VideosView
        auth={auth}
        videos={videos}
        trails={trails}
        driveUnassigned={driveUnassigned}
        onConnectDrive={handleConnectDrive}
        onDataChanged={loadWorkspaceData}
        onNavigate={navigate}
      />
    );
  } else if (trailDetailMatch) {
    const tId = trailDetailMatch[1];
    content = (
      <TrailDetailView
        trail={trails.find((t) => t.id === tId)}
        trails={trails}
        videos={videos}
        driveUnassigned={driveUnassigned}
        onConnectDrive={handleConnectDrive}
        onDataChanged={loadWorkspaceData}
        onRecordInTrail={(id) => {
          navigate('/gravar');
          setRecorderTrailId(id);
        }}
        onNavigate={navigate}
      />
    );
  } else if (path === '/trilhas') {
    content = (
      <TrailsView
        auth={auth}
        connection={connection}
        driveRoot={driveRoot}
        trails={trails}
        onConnectDrive={handleConnectDrive}
        onDataChanged={loadWorkspaceData}
        onNavigate={navigate}
      />
    );
  } else if (path === '/biblioteca') {
    content = (
      <LibraryView
        auth={auth}
        playlists={playlists}
        onRefresh={loadWorkspaceData}
        onNavigate={navigate}
      />
    );
  } else if (path === '/configuracoes') {
    content = (
      <SettingsView
        auth={auth}
        connection={connection}
        driveConnected={driveConnected}
        driveEmail={driveEmail}
        driveQuota={driveQuota}
        driveRoot={driveRoot}
        backendBadge={backendBadge}
        onConnectDrive={handleConnectDrive}
        onRefreshQuota={refreshDriveQuota}
        onDisconnectDrive={handleDisconnectDrive}
        onLogout={handleLogout}
      />
    );
  } else {
    content = (
      <div className="rk-empty">
        <h1>Página não encontrada</h1>
        <p>O endereço solicitado não existe ou foi movido.</p>
        <div className="rk-row">
          <button
            type="button"
            className="rk-btn rk-btn--outline"
            onClick={() => navigate('/inicio')}
          >
            Ir para o início
          </button>
          <button
            type="button"
            className="rk-btn rk-btn--primary"
            onClick={() => navigate('/gravar')}
          >
            Gravar tela
          </button>
        </div>
      </div>
    );
  }

  return (
    <WorkspaceLayout
      currentPath={path}
      auth={auth}
      backendBadge={backendBadge}
      onNavigate={navigate}
    >
      {globalNotice && (
        <div className="rk-alert rk-alert--error" role="alert" style={{ marginBottom: 16 }}>
          {globalNotice}
        </div>
      )}
      <Suspense fallback={<RouteFallback />}>{content}</Suspense>
    </WorkspaceLayout>
  );
}
