import { HardDrive, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { rekfyApi, type AuthState, type DriveConnectionRecord } from '../api/rekfyApi';
import type { DriveFolder, DriveStorageQuota } from '../drive';
import type { DriveSessionContext } from '../types/driveSession';
import { formatBytes } from '../utils/format';

interface SettingsViewProps {
  readonly auth: AuthState;
  readonly connection: DriveConnectionRecord | null;
  readonly driveConnected: boolean;
  readonly driveEmail: string | null;
  readonly driveQuota: DriveStorageQuota | null;
  readonly driveRoot: DriveFolder | null;
  readonly backendBadge: string | null;
  readonly onConnectDrive: () => Promise<DriveSessionContext | null>;
  readonly onRefreshQuota: () => Promise<void>;
  readonly onDisconnectDrive: () => Promise<void>;
  readonly onLogout: () => Promise<void>;
}

export function SettingsView({
  auth,
  connection,
  driveConnected,
  driveEmail,
  driveQuota,
  driveRoot,
  backendBadge,
  onConnectDrive,
  onRefreshQuota,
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

        {driveConnected && driveQuota && (
          <div className="rk-stack" style={{ paddingTop: 6 }}>
            <div className="rk-between">
              <strong style={{ fontSize: 13 }}>Armazenamento disponível</strong>
              <button
                type="button"
                className="rk-btn rk-btn--outline"
                onClick={() => void onRefreshQuota()}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Atualizar espaço</span>
              </button>
            </div>
            <div className="rk-telemetry">
              <div className="rk-stat">
                <span>Livre</span>
                <strong>
                  {driveQuota.unlimited ? 'Ilimitado' : formatBytes(driveQuota.availableBytes)}
                </strong>
              </div>
              <div className="rk-stat">
                <span>Usado</span>
                <strong>{formatBytes(driveQuota.usageBytes)}</strong>
              </div>
              <div className="rk-stat">
                <span>Total</span>
                <strong>
                  {driveQuota.unlimited ? 'Sem limite' : formatBytes(driveQuota.limitBytes)}
                </strong>
              </div>
              <div className="rk-stat">
                <span>Lixeira</span>
                <strong>{formatBytes(driveQuota.usageInDriveTrashBytes)}</strong>
              </div>
            </div>
            {!driveQuota.unlimited && driveQuota.percentUsed !== null && (
              <>
                <div className="rk-progress" aria-label="Uso do Google Drive">
                  <span
                    style={{
                      width: `${driveQuota.percentUsed}%`,
                      background: driveQuota.percentUsed >= 90 ? '#d9433d' : undefined,
                    }}
                  />
                </div>
                {driveQuota.percentUsed >= 90 && (
                  <div className="rk-alert">
                    Seu Google Drive está com {driveQuota.percentUsed}% de uso. Libere espaço antes
                    de enviar vídeos longos.
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <p className="rk-small-muted">
          O token Google fica apenas na memória do navegador e é limpo ao fechar a aba. Desconectar
          não apaga vídeos nem pastas do seu Google Drive.
        </p>
      </div>

      <div className="rk-card">
        <h2>Ambiente</h2>
        <p className="rk-sub">{backendBadge ?? 'Modo local (sem API Worker conectada)'}</p>
      </div>
    </div>
  );
}
