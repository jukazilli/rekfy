/**
 * Google Drive API v3 client (browser-direct, zero backend proxy).
 *
 * Implements Gate 1 validation rules (ADR 004, ADR 006, ADR 009, ADR 011):
 * - Structure: `Meu Drive / Rekfy / <Nome da trilha>` and `Meu Drive / Rekfy / Sem trilha`
 * - Idempotent lookup/creation via `appProperties` + stable Drive folder IDs
 * - Direct browser → Google resumable upload with progress, cancel, and resume/retry
 * - Per-file sharing ONLY (`anyone / reader / allowFileDiscovery=false`) — never shares a folder
 * - Never logs access tokens or resumable upload session URIs
 */

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

/** 5 MiB (multiple of 256 KiB as required by Google Drive resumable upload protocol). */
export const DEFAULT_UPLOAD_CHUNK_BYTES = 5 * 1024 * 1024;

export interface DriveFolder {
  readonly id: string;
  readonly name: string;
  readonly role: 'root' | 'unassigned' | 'trail';
  readonly trailKey?: string;
}

export interface UploadedDriveFile {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly webViewLink: string;
  readonly resourceKey?: string;
  readonly embedUrl: string;
  readonly parents: readonly string[];
}

export interface ResumableSessionState {
  readonly uploadUri: string;
  readonly totalBytes: number;
  readonly fileName: string;
  readonly mimeType: string;
  readonly parentFolderId: string;
}

export interface UploadProgress {
  readonly uploadedBytes: number;
  readonly totalBytes: number;
  readonly percent: number;
}

export interface ShareResult {
  readonly ok: boolean;
  readonly mode: 'anyone' | 'restricted';
  readonly restrictedByPolicy?: boolean;
  readonly message: string;
}

function escapeDriveQueryValue(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
}

export function normalizeTrailKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function buildDriveEmbedUrl(fileId: string, resourceKey?: string): string {
  const base = `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
  if (resourceKey) {
    return `${base}?resourcekey=${encodeURIComponent(resourceKey)}`;
  }
  return base;
}

export function buildDriveFallbackUrl(
  fileId: string,
  webViewLink?: string,
  resourceKey?: string,
): string {
  if (webViewLink) return webViewLink;
  const base = `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
  return resourceKey ? `${base}?resourcekey=${encodeURIComponent(resourceKey)}` : base;
}

async function driveJsonFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetchImpl(url, { ...init, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody.error?.message) {
        detail = `${detail}: ${errBody.error.message}`;
      }
    } catch {
      // Keep status fallback.
    }
    const err = new Error(detail) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

async function findFolderByAppProperty(
  accessToken: string,
  appPropertyFilters: Readonly<Record<string, string>>,
  parentId?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DriveFolder | null> {
  const clauses = [
    `mimeType = '${FOLDER_MIME}'`,
    'trashed = false',
    ...Object.entries(appPropertyFilters).map(
      ([k, v]) => `appProperties has { key='${escapeDriveQueryValue(k)}' and value='${escapeDriveQueryValue(v)}' }`,
    ),
  ];
  if (parentId) {
    clauses.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  }
  const q = encodeURIComponent(clauses.join(' and '));
  const data = await driveJsonFetch<{
    files?: Array<{ id: string; name: string; appProperties?: Record<string, string> }>;
  }>(
    `${DRIVE_API_BASE}/files?q=${q}&fields=files(id,name,appProperties)&pageSize=10&spaces=drive`,
    accessToken,
    {},
    fetchImpl,
  );
  const match = data.files?.[0];
  if (!match) return null;
  const role =
    match.appProperties?.rekfyRole === 'root' ||
    match.appProperties?.rekfyRole === 'unassigned' ||
    match.appProperties?.rekfyRole === 'trail'
      ? match.appProperties.rekfyRole
      : 'trail';
  return {
    id: match.id,
    name: match.name,
    role,
    trailKey: match.appProperties?.rekfyTrailKey,
  };
}

async function createFolder(
  accessToken: string,
  name: string,
  appProperties: Readonly<Record<string, string>>,
  parentId?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DriveFolder> {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: FOLDER_MIME,
    appProperties,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }
  const created = await driveJsonFetch<{ id: string; name: string }>(
    `${DRIVE_API_BASE}/files?fields=id,name`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(metadata),
    },
    fetchImpl,
  );
  const role =
    appProperties.rekfyRole === 'root' ||
    appProperties.rekfyRole === 'unassigned' ||
    appProperties.rekfyRole === 'trail'
      ? appProperties.rekfyRole
      : 'trail';
  return {
    id: created.id,
    name: created.name,
    role,
    trailKey: appProperties.rekfyTrailKey,
  };
}

export async function ensureRootFolder(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DriveFolder> {
  const existing = await findFolderByAppProperty(
    accessToken,
    { rekfyRole: 'root' },
    undefined,
    fetchImpl,
  );
  if (existing) return existing;
  return createFolder(accessToken, 'Rekfy', { rekfyRole: 'root' }, undefined, fetchImpl);
}

export async function ensureUnassignedFolder(
  accessToken: string,
  rootFolderId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DriveFolder> {
  const existing = await findFolderByAppProperty(
    accessToken,
    { rekfyRole: 'unassigned' },
    rootFolderId,
    fetchImpl,
  );
  if (existing) return existing;
  return createFolder(
    accessToken,
    'Sem trilha',
    { rekfyRole: 'unassigned' },
    rootFolderId,
    fetchImpl,
  );
}

export async function ensureTrailFolder(
  accessToken: string,
  rootFolderId: string,
  trailName: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DriveFolder> {
  const cleanName = trailName.trim();
  if (!cleanName) {
    throw new Error('Informe um nome válido para a trilha.');
  }
  const trailKey = normalizeTrailKey(cleanName) || 'trilha';
  const existing = await findFolderByAppProperty(
    accessToken,
    { rekfyRole: 'trail', rekfyTrailKey: trailKey },
    rootFolderId,
    fetchImpl,
  );
  if (existing) return existing;
  return createFolder(
    accessToken,
    cleanName,
    { rekfyRole: 'trail', rekfyTrailKey: trailKey },
    rootFolderId,
    fetchImpl,
  );
}

export async function listTrailFolders(
  accessToken: string,
  rootFolderId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DriveFolder[]> {
  const q = encodeURIComponent(
    `'${escapeDriveQueryValue(rootFolderId)}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
  );
  const data = await driveJsonFetch<{
    files?: Array<{ id: string; name: string; appProperties?: Record<string, string> }>;
  }>(
    `${DRIVE_API_BASE}/files?q=${q}&fields=files(id,name,appProperties)&pageSize=100&orderBy=name`,
    accessToken,
    {},
    fetchImpl,
  );
  return (data.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    role: f.appProperties?.rekfyRole === 'unassigned' ? 'unassigned' : 'trail',
    trailKey: f.appProperties?.rekfyTrailKey,
  }));
}

export async function initiateResumableUpload(
  accessToken: string,
  params: {
    fileName: string;
    mimeType: string;
    totalBytes: number;
    parentFolderId: string;
    idempotencyKey: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<ResumableSessionState> {
  const res = await fetchImpl(
    `${DRIVE_UPLOAD_BASE}?uploadType=resumable&fields=id,name,mimeType,webViewLink,resourceKey,parents`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': params.mimeType || 'video/webm',
        'X-Upload-Content-Length': String(params.totalBytes),
      },
      body: JSON.stringify({
        name: params.fileName,
        mimeType: params.mimeType || 'video/webm',
        parents: [params.parentFolderId],
        appProperties: {
          rekfyIdempotencyKey: params.idempotencyKey,
        },
      }),
    },
  );

  if (!res.ok) {
    throw new Error(`Falha ao iniciar upload retomável (HTTP ${res.status}).`);
  }
  const uploadUri = res.headers.get('Location');
  if (!uploadUri) {
    throw new Error('Google Drive não retornou o endereço da sessão de upload.');
  }
  return {
    uploadUri,
    totalBytes: params.totalBytes,
    fileName: params.fileName,
    mimeType: params.mimeType || 'video/webm',
    parentFolderId: params.parentFolderId,
  };
}

function parseCommittedOffset(rangeHeader: string | null): number {
  if (!rangeHeader) return 0;
  const match = /bytes=0-(\d+)/i.exec(rangeHeader);
  if (!match || !match[1]) return 0;
  return Number(match[1]) + 1;
}

export async function queryResumableOffset(
  session: ResumableSessionState,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<{ offset: number; completedFile?: UploadedDriveFile }> {
  const res = await fetchImpl(session.uploadUri, {
    method: 'PUT',
    headers: {
      'Content-Range': `bytes */${session.totalBytes}`,
    },
    signal,
  });

  if (res.status === 200 || res.status === 201) {
    const file = (await res.json()) as {
      id: string;
      name: string;
      mimeType: string;
      webViewLink?: string;
      resourceKey?: string;
      parents?: string[];
    };
    return {
      offset: session.totalBytes,
      completedFile: {
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        webViewLink: buildDriveFallbackUrl(file.id, file.webViewLink, file.resourceKey),
        resourceKey: file.resourceKey,
        embedUrl: buildDriveEmbedUrl(file.id, file.resourceKey),
        parents: file.parents ?? [session.parentFolderId],
      },
    };
  }

  if (res.status === 308) {
    return { offset: parseCommittedOffset(res.headers.get('Range')) };
  }

  throw new Error(`Sessão de upload expirada ou inválida (HTTP ${res.status}).`);
}

export async function runResumableUpload(
  session: ResumableSessionState,
  blob: Blob,
  options: {
    startOffset?: number;
    chunkBytes?: number;
    signal?: AbortSignal;
    onProgress?: (progress: UploadProgress) => void;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<UploadedDriveFile> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const chunkBytes = options.chunkBytes ?? DEFAULT_UPLOAD_CHUNK_BYTES;
  const totalBytes = blob.size;
  let offset = Math.max(0, options.startOffset ?? 0);

  while (offset < totalBytes) {
    const end = Math.min(offset + chunkBytes, totalBytes);
    const slice = blob.slice(offset, end);
    const res = await fetchImpl(session.uploadUri, {
      method: 'PUT',
      headers: {
        'Content-Type': session.mimeType,
        'Content-Range': `bytes ${offset}-${end - 1}/${totalBytes}`,
      },
      body: slice,
      signal: options.signal,
    });

    if (res.status === 308) {
      const committed = parseCommittedOffset(res.headers.get('Range'));
      offset = committed > offset ? committed : end;
      options.onProgress?.({
        uploadedBytes: offset,
        totalBytes,
        percent: Math.round((offset / Math.max(1, totalBytes)) * 100),
      });
      continue;
    }

    if (res.status === 200 || res.status === 201) {
      const file = (await res.json()) as {
        id: string;
        name: string;
        mimeType: string;
        webViewLink?: string;
        resourceKey?: string;
        parents?: string[];
      };
      options.onProgress?.({ uploadedBytes: totalBytes, totalBytes, percent: 100 });
      return {
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        webViewLink: buildDriveFallbackUrl(file.id, file.webViewLink, file.resourceKey),
        resourceKey: file.resourceKey,
        embedUrl: buildDriveEmbedUrl(file.id, file.resourceKey),
        parents: file.parents ?? [session.parentFolderId],
      };
    }

    throw new Error(`Upload interrompido pelo Google Drive (HTTP ${res.status}).`);
  }

  // Edge case: all bytes were already committed; confirm final metadata.
  const check = await queryResumableOffset(session, options.signal, fetchImpl);
  if (check.completedFile) {
    options.onProgress?.({ uploadedBytes: totalBytes, totalBytes, percent: 100 });
    return check.completedFile;
  }
  throw new Error('Upload não confirmou metadados finais no Google Drive.');
}

export async function publishDriveFile(
  accessToken: string,
  fileId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ShareResult> {
  const res = await fetchImpl(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}/permissions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'anyone',
      role: 'reader',
      allowFileDiscovery: false,
    }),
  });

  if (res.ok) {
    return {
      ok: true,
      mode: 'anyone',
      message:
        'Permissão aplicada apenas a este arquivo: qualquer pessoa com o link (leitor, sem descoberta).',
    };
  }

  if (res.status === 403 || res.status === 400) {
    return {
      ok: false,
      mode: 'restricted',
      restrictedByPolicy: true,
      message:
        'A política desta conta/Workspace bloqueou compartilhamento por link público. O arquivo permanece restrito.',
    };
  }

  return {
    ok: false,
    mode: 'restricted',
    message: `Não foi possível publicar o arquivo (HTTP ${res.status}).`,
  };
}

export interface DriveStorageQuota {
  readonly limitBytes: number | null;
  readonly usageBytes: number;
  readonly usageInDriveBytes: number;
  readonly usageInDriveTrashBytes: number;
  readonly availableBytes: number | null;
  readonly percentUsed: number | null;
  readonly unlimited: boolean;
}

export interface GoogleAccountInfo {
  readonly accountRef: string;
  readonly email: string;
  readonly quota: DriveStorageQuota | null;
}

function parseQuota(raw?: {
  limit?: string | number;
  usage?: string | number;
  usageInDrive?: string | number;
  usageInDriveTrash?: string | number;
}): DriveStorageQuota | null {
  if (!raw) return null;
  const toNonNeg = (v: string | number | undefined): number => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const hasLimit = raw.limit !== undefined && raw.limit !== null && String(raw.limit).trim() !== '';
  const limitBytes = hasLimit ? toNonNeg(raw.limit) : null;
  const usageBytes = toNonNeg(raw.usage);
  const usageInDriveBytes = toNonNeg(raw.usageInDrive);
  const usageInDriveTrashBytes = toNonNeg(raw.usageInDriveTrash);
  const unlimited = limitBytes === null || limitBytes === 0;
  const availableBytes = unlimited ? null : Math.max(0, limitBytes - usageBytes);
  const percentUsed = unlimited
    ? null
    : Math.min(100, Math.round((usageBytes / limitBytes) * 100));

  return {
    limitBytes: unlimited ? null : limitBytes,
    usageBytes,
    usageInDriveBytes,
    usageInDriveTrashBytes,
    availableBytes,
    percentUsed,
    unlimited,
  };
}

export async function getGoogleDriveAbout(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GoogleAccountInfo> {
  const data = await driveJsonFetch<{
    user?: { emailAddress?: string; permissionId?: string };
    storageQuota?: {
      limit?: string | number;
      usage?: string | number;
      usageInDrive?: string | number;
      usageInDriveTrash?: string | number;
    };
  }>(
    `${DRIVE_API_BASE}/about?fields=user(emailAddress,permissionId),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)`,
    accessToken,
    {},
    fetchImpl,
  );
  const email = data.user?.emailAddress?.trim() || 'google-account';
  const accountRef = data.user?.permissionId?.trim() || email;
  return {
    accountRef,
    email,
    quota: parseQuota(data.storageQuota),
  };
}

export async function getGoogleAccountRef(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GoogleAccountInfo> {
  return getGoogleDriveAbout(accessToken, fetchImpl);
}

export async function renameDriveItem(
  accessToken: string,
  itemId: string,
  newName: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; name: string }> {
  const cleanName = newName.trim();
  if (!cleanName) throw new Error('Informe um nome válido.');
  return driveJsonFetch<{ id: string; name: string }>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(itemId)}?fields=id,name`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ name: cleanName }),
    },
    fetchImpl,
  );
}

export async function moveDriveFile(
  accessToken: string,
  fileId: string,
  addParentId: string,
  removeParentId?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; parents: string[] }> {
  const params = new URLSearchParams({ addParents: addParentId, fields: 'id,parents' });
  if (removeParentId && removeParentId !== addParentId) {
    params.set('removeParents', removeParentId);
  }
  return driveJsonFetch<{ id: string; parents: string[] }>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({}),
    },
    fetchImpl,
  );
}

export async function trashDriveFile(
  accessToken: string,
  fileId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await driveJsonFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,trashed`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ trashed: true }),
    },
    fetchImpl,
  );
}

export async function deleteEmptyDriveFolder(
  accessToken: string,
  folderId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; reason: 'not_empty' }> {
  const q = encodeURIComponent(`'${escapeDriveQueryValue(folderId)}' in parents and trashed = false`);
  const children = await driveJsonFetch<{ files?: Array<{ id: string }> }>(
    `${DRIVE_API_BASE}/files?q=${q}&fields=files(id)&pageSize=1`,
    accessToken,
    {},
    fetchImpl,
  );
  if ((children.files?.length ?? 0) > 0) {
    return { ok: false, reason: 'not_empty' };
  }
  await trashDriveFile(accessToken, folderId, fetchImpl);
  return { ok: true };
}

export interface DriveFolderStatus {
  readonly exists: boolean;
  readonly trashed: boolean;
  readonly name?: string;
  readonly parents?: readonly string[];
}

export async function checkDriveFolderStatus(
  accessToken: string,
  folderId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DriveFolderStatus> {
  const res = await fetchImpl(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(folderId)}?fields=id,name,trashed,parents`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (res.status === 404) {
    return { exists: false, trashed: false };
  }
  if (!res.ok) {
    throw new Error(`Falha ao verificar pasta no Drive (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as {
    name?: string;
    trashed?: boolean;
    parents?: string[];
  };
  return {
    exists: !data.trashed,
    trashed: Boolean(data.trashed),
    name: data.name,
    parents: data.parents,
  };
}
