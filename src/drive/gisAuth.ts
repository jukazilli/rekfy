/**
 * Google Identity Services (GIS) client-side OAuth helper.
 *
 * Security invariants (ADR 004):
 * - Requests strictly the minimum scope: `drive.file`
 * - Keeps access tokens exclusively in memory (never localStorage/sessionStorage/logs)
 * - Uses only the public Web Client ID from `VITE_GOOGLE_CLIENT_ID`
 */

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

export interface GisTokenResponse {
  readonly access_token?: string;
  readonly expires_in?: number | string;
  readonly error?: string;
  readonly error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GisTokenClient;
  revoke: (token: string, done: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export interface MemoryAuthState {
  readonly accessToken: string;
  readonly expiresAtMs: number;
}

let inMemoryAuth: MemoryAuthState | null = null;
let scriptPromise: Promise<void> | null = null;
let unloadListenerRegistered = false;

export function clearMemoryAuth(): void {
  inMemoryAuth = null;
}

function ensureUnloadCleanup(): void {
  if (unloadListenerRegistered || typeof window === 'undefined') return;
  unloadListenerRegistered = true;
  window.addEventListener('pagehide', () => {
    clearMemoryAuth();
  });
}

export function getConfiguredGoogleClientId(): string {
  const raw = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getActiveAccessToken(nowMs = Date.now()): string | null {
  ensureUnloadCleanup();
  if (!inMemoryAuth) return null;
  if (inMemoryAuth.expiresAtMs - 30_000 <= nowMs) {
    inMemoryAuth = null;
    return null;
  }
  return inMemoryAuth.accessToken;
}

export function getAuthExpiryMs(): number | null {
  return inMemoryAuth ? inMemoryAuth.expiresAtMs : null;
}

export function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (scriptPromise) {
    return scriptPromise;
  }
  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar Google Identity Services.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Não foi possível carregar o script do Google Identity Services.'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export async function requestDriveAccessToken(
  options: { clientId?: string; prompt?: '' | 'consent' | 'select_account' } = {},
): Promise<{ ok: true; expiresAtMs: number } | { ok: false; message: string }> {
  const clientId = (options.clientId ?? getConfiguredGoogleClientId()).trim();
  if (!clientId) {
    return {
      ok: false,
      message:
        'VITE_GOOGLE_CLIENT_ID não configurado em .env.local. Provisione um Client ID Web no Google Cloud Console com origem http://localhost:5173.',
    };
  }

  try {
    await loadGisScript();
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao carregar biblioteca Google.',
    };
  }

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    return {
      ok: false,
      message: 'Google Identity Services não inicializou corretamente neste navegador.',
    };
  }

  return new Promise((resolve) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_FILE_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          resolve({
            ok: false,
            message:
              response.error_description ||
              response.error ||
              'Autorização do Google Drive não concedida.',
          });
          return;
        }
        const expiresInSec = Number(response.expires_in ?? 3600);
        const expiresAtMs = Date.now() + Math.max(60, expiresInSec) * 1000;
        inMemoryAuth = {
          accessToken: response.access_token,
          expiresAtMs,
        };
        resolve({ ok: true, expiresAtMs });
      },
      error_callback: (err) => {
        resolve({
          ok: false,
          message:
            err.type === 'popup_closed'
              ? 'Janela de autorização fechada antes da conclusão.'
              : err.message || 'Não foi possível abrir o consentimento do Google.',
        });
      },
    });

    client.requestAccessToken({ prompt: options.prompt ?? 'consent' });
  });
}

export async function disconnectDriveAuth(): Promise<void> {
  const token = inMemoryAuth?.accessToken ?? null;
  inMemoryAuth = null;
  if (!token) return;
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) return;
  await new Promise<void>((resolve) => {
    try {
      oauth2.revoke(token, () => resolve());
    } catch {
      resolve();
    }
  });
}
