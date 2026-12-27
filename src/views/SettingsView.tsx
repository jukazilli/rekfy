import { HardDrive, LogIn, LogOut } from 'lucide-react';
import { rekfyApi, type AuthState, type DriveConnectionRecord } from '../api/rekfyApi';
import type { DriveFolder } from '../drive';

interface SettingsViewProps {
  readonly auth: AuthState;
  readonly connection: DriveConnectionRecord | null;
  readonly driveConnected: boolean;
  readonly driveEmail: string | null;
  readonly driveRoot: DriveFolder | null;
  readonly backendBadge: string | null;
  readonly onConnectDrive: () => Promise<boolean>;
  readonly onDisconnectDrive: () => Promise<void>;
  readonly onLogout: () => Promise<void>;
}

export function SettingsView({
  auth,
  connection,
  driveConnected,
  driveEmail,
  driveRoot,
  backendBadge,
  onConnectDrive,
  onDisconnectDrive,
  onLogout,
}: SettingsViewProps) {
  return (
    <div className="rk-stack">
      <div className="rk-page-head" style={{ marginBottom: 4 }}>
        <div>
          <h1>Configurações</h1>
          <p className="rk-sub">Gerencie sua conta Satortenet e o vínculo com o Google Drive.</p>
        </div>
      </div>

      <div className="rk-card">
        <div className="rk-between">
          <div>
            <h2>Conta Satortenet (SSO central)</h2>
            <p className="rk-sub">
              {auth.authenticated && auth.user
                ? `${auth.user.displayName} (${auth.user.email})`
                : 'Não conectada'}
            </p>
          </div>
          {auth.authenticated ? (
            <button type="button" className="rk-btn rk-btn--outline" onClick={() => void onLogout()}>
              <LogOut size={15} aria-hidden="true" />
              <span>Sair</span>
            </button>
          ) : (
            <a className="rk-btn rk-btn--primary" href={rekfyApi.loginUrl('/configuracoes')}>
              <LogIn size={15} aria-hidden="true" />
              <span>Entrar</span>
            </a>
          )}
        </div>
      </div>

      <div className="rk-card">
        <div className="rk-between">
          <div>
            <h2>Google Drive (escopo mínimo drive.file)</h2>
            <p className="rk-sub">
              {driveConnected
                ? `Conectado${driveEmail ? ` · ${driveEmail}` : ''}${driveRoot ? ` · Pasta Rekfy (${driveRoot.id})` : ''}`
                : connection
                  ? `Pasta vinculada no banco (${connection.root_folder_id}) — sessão temporária expirada ou desconectada.`
                  : 'Nenhuma conta Google autorizada nesta sessão.'}
            </p>
          </div>
          {driveConnected ? (
            <button
              type="button"
              className="rk-btn rk-btn--outline"
              onClick={() => void onDisconnectDrive()}
            >
              <span>Desconectar</span>
            </button>
          ) : (
            <button
              type="button"
              className="rk-btn rk-btn--primary"
              onClick={() => void onConnectDrive()}
            >
              <HardDrive size={15} aria-hidden="true" />
              <span>Conectar Drive</span>
            </button>
          )}
        </div>
        <p className="rk-small-muted">
          O token Google fica apenas na memória do navegador. Desconectar não apaga vídeos nem
          pastas do seu Google Drive.
        </p>
      </div>

      <div className="rk-card">
        <h2>Ambiente</h2>
        <p className="rk-sub">{backendBadge ?? 'Modo local (sem API Worker conectada)'}</p>
      </div>
    </div>
  );
}
