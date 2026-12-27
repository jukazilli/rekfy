import { useCallback, useEffect, useState } from 'react';
import {
  rekfyApi,
  type AuthState,
  type DriveConnectionRecord,
  type LibraryPlaylist,
  type TrailRecord,
  type VideoRecord,
} from './api/rekfyApi';
import {
  clearMemoryAuth,
  disconnectDriveAuth,
  ensureRootFolder,
  ensureUnassignedFolder,
  getActiveAccessToken,
  getGoogleDriveAbout,
  requestDriveAccessToken,
  type DriveFolder,
  type DriveStorageQuota,
} from './drive';
import { PublicLayout, WorkspaceLayout } from './components/Layout';
import { LandingView } from './views/LandingView';
import { WorkspaceHomeView } from './views/WorkspaceHomeView';
import { RecorderView } from './views/RecorderView';
import { VideosView } from './views/VideosView';
import { TrailsView } from './views/TrailsView';
import { TrailDetailView } from './views/TrailDetailView';
import { ViewerView } from './views/ViewerView';
import { LibraryView } from './views/LibraryView';
import { SettingsView } from './views/SettingsView';

const ANON_AUTH: AuthState = { authenticated: false, user: null, ssoBound: false };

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

  const handleConnectDrive = useCallback(async (): Promise<boolean> => {
    setGlobalNotice(null);
    const res = await requestDriveAccessToken({ prompt: 'consent' });
    if (!res.ok) {
      setDriveConnected(false);
      setDriveQuota(null);
      setGlobalNotice(res.message);
      return false;
    }
    const token = getActiveAccessToken();
    if (!token) return false;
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
      if (auth.authenticated) {
        const { connection: saved } = await rekfyApi.upsertConnection({
          googleAccountRef: about.accountRef,
          rootFolderId: root.id,
          unassignedFolderId: unassigned.id,
        });
        setConnection(saved);
        await loadWorkspaceData();
      }
      return true;
    } catch (err) {
      clearMemoryAuth();
      setDriveConnected(false);
      setDriveQuota(null);
      setGlobalNotice(
        err instanceof Error ? err.message : 'Erro ao vincular pastas no Google Drive.',
      );
      return false;
    }
  }, [auth.authenticated, driveAccountRef, loadWorkspaceData]);

  const handleDisconnectDrive = useCallback(async () => {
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
      <ViewerView
        kind="video"
        token={decodeURIComponent(viewerVideoMatch[1] ?? '')}
        auth={auth}
        onNavigate={navigate}
      />
    );
  }
  const viewerTrailMatch = /^\/t\/([^/]+)$/.exec(path);
  if (viewerTrailMatch) {
    return (
      <ViewerView
        kind="trail"
        token={decodeURIComponent(viewerTrailMatch[1] ?? '')}
        auth={auth}
        onNavigate={navigate}
      />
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

  // Public Blog placeholder until Wave 2 SSR connects to satortenet-painel
  if (path === '/blog' || path.startsWith('/blog/')) {
    return (
      <PublicLayout auth={auth} headerVariant="dark" currentPath="/blog" fullBleed onNavigate={navigate}>
        <section className="rk-blog-soon">
          <div className="rk-pub-wrap rk-blog-soon__in">
            <span className="rk-eyebrow rk-eyebrow--dark">Blog Rekfy · Em breve</span>
            <h1>Guias práticos sobre suporte técnico, implantação e treinamentos em vídeo</h1>
            <p>
              Estamos preparando nossa central editorial integrada ao ecossistema Satortenet com
              artigos diretos ao ponto sobre gravação de tela, organização em trilhas no Google
              Drive e atendimento assíncrono de clientes.
            </p>
            <div className="rk-row" style={{ justifyContent: 'center', marginTop: 8 }}>
              <button
                type="button"
                className="rk-btn rk-btn--primary"
                onClick={() => navigate('/gravar')}
              >
                <span>Começar a gravar tela</span>
              </button>
              <button
                type="button"
                className="rk-btn rk-btn--ghost-dark"
                onClick={() => {
                  navigate('/');
                  window.setTimeout(() => {
                    document.querySelector('#simulador')?.scrollIntoView({ behavior: 'smooth' });
                  }, 60);
                }}
              >
                <span>Simular trilha no Drive</span>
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

  let content = (
    <WorkspaceHomeView auth={auth} trails={trails} videos={videos} onNavigate={navigate} />
  );

  if (path === '/gravar') {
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
        videos={videos}
        onConnectDrive={handleConnectDrive}
        onDataChanged={loadWorkspaceData}
        onRecordInTrail={(id) => {
          setRecorderTrailId(id);
          navigate('/gravar');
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
      {content}
    </WorkspaceLayout>
  );
}
