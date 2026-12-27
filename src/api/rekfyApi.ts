export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly emailVerified: boolean;
}

export interface AuthState {
  readonly authenticated: boolean;
  readonly user: AuthUser | null;
  readonly ssoBound: boolean;
}

export interface DriveConnectionRecord {
  readonly id: string;
  readonly google_account_ref: string;
  readonly root_folder_id: string;
  readonly unassigned_folder_id: string | null;
  readonly status: 'active' | 'disconnected';
}

export interface TrailRecord {
  readonly id: string;
  readonly connection_id: string;
  readonly folder_id: string;
  readonly title: string;
  readonly status: 'active' | 'archived';
  readonly video_count?: number;
  readonly has_active_share?: boolean;
  readonly share_access_mode?: 'anyone' | 'restricted' | null;
}

export interface VideoRecord {
  readonly id: string;
  readonly connection_id: string;
  readonly trail_id: string | null;
  readonly provider_file_id: string;
  readonly resource_key: string | null;
  readonly web_view_link: string | null;
  readonly title: string;
  readonly mime_type: string;
  readonly duration_ms: number;
  readonly size_bytes: number;
  readonly position: number;
  readonly publication_state:
    | 'private'
    | 'published_anyone'
    | 'published_restricted'
    | 'unavailable';
  readonly has_active_share?: boolean;
  readonly share_access_mode?: 'anyone' | 'restricted' | null;
}

export interface ShareLinkResult {
  readonly id: string;
  readonly token: string | null;
  readonly shareUrl: string | null;
  readonly accessMode: 'anyone' | 'restricted';
  readonly updatedExisting?: boolean;
}

export interface ActiveTrailShareState {
  readonly id: string;
  readonly accessMode: 'anyone' | 'restricted';
  readonly createdAt: string;
  readonly videoIds: readonly string[];
}

export interface PublicVideoPayload {
  readonly id: string;
  readonly title: string;
  readonly mimeType: string;
  readonly durationMs: number;
  readonly accessMode: 'anyone' | 'restricted';
  readonly publicationState: string;
  readonly embedUrl: string;
  readonly webViewLink: string;
}

export interface PublicTrailPayload {
  readonly id: string;
  readonly title: string;
  readonly accessMode: 'anyone' | 'restricted';
  readonly videos: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly mimeType: string;
    readonly durationMs: number;
    readonly position: number;
    readonly embedUrl: string;
    readonly webViewLink: string;
  }>;
}

export interface PlaylistItemRecord {
  readonly id: string;
  readonly playlistId: string;
  readonly targetKind: 'video_share' | 'trail_share';
  readonly alias: string | null;
  readonly resolvedTitle: string | null;
  readonly position: number;
  readonly shareActive: boolean;
}

export interface LibraryPlaylist {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly items: readonly PlaylistItemRecord[];
}

export interface HealthPayload {
  readonly ok: boolean;
  readonly service: string;
  readonly env: string;
  readonly db: 'connected' | 'unconfigured' | 'error';
  readonly rekfyAppRole: boolean;
  readonly ssoBound: boolean;
}

async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data;
}

export const rekfyApi = {
  health: () => apiJson<HealthPayload>('/api/v1/health'),
  authMe: () => apiJson<AuthState>('/api/v1/auth/me'),
  logout: () => apiJson<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' }),
  loginUrl: (returnTo = '/inicio') =>
    `/api/v1/auth/login?returnTo=${encodeURIComponent(returnTo)}`,

  listConnections: () =>
    apiJson<{ connections: DriveConnectionRecord[] }>('/api/v1/drive-connections'),
  upsertConnection: (payload: {
    googleAccountRef: string;
    rootFolderId: string;
    unassignedFolderId?: string;
  }) =>
    apiJson<{ connection: DriveConnectionRecord }>('/api/v1/drive-connections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listTrails: () => apiJson<{ trails: TrailRecord[] }>('/api/v1/trails'),
  createTrail: (payload: { connectionId: string; folderId: string; title: string }) =>
    apiJson<{ trail: TrailRecord }>('/api/v1/trails', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTrail: (id: string, payload: { title?: string; status?: 'active' | 'archived' }) =>
    apiJson<{ trail: TrailRecord }>(`/api/v1/trails/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteTrail: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/trails/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  reorderTrail: (id: string, videoIds: readonly string[]) =>
    apiJson<{ ok: boolean }>(`/api/v1/trails/${encodeURIComponent(id)}/reorder`, {
      method: 'POST',
      body: JSON.stringify({ videoIds }),
    }),
  getTrailShare: (id: string) =>
    apiJson<{ activeShare: ActiveTrailShareState | null }>(
      `/api/v1/trails/${encodeURIComponent(id)}/share`,
    ),
  shareTrail: (
    id: string,
    payload: { accessMode: 'anyone' | 'restricted'; videoIds: string[]; rotate?: boolean },
  ) =>
    apiJson<{ share: ShareLinkResult }>(`/api/v1/trails/${encodeURIComponent(id)}/share`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  revokeTrailShare: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/trails/${encodeURIComponent(id)}/share`, {
      method: 'DELETE',
    }),

  listVideos: () => apiJson<{ videos: VideoRecord[] }>('/api/v1/videos'),
  createVideo: (payload: {
    connectionId: string;
    trailId: string | null;
    providerFileId: string;
    resourceKey?: string;
    webViewLink?: string;
    title: string;
    mimeType: string;
    durationMs: number;
    sizeBytes: number;
    idempotencyKey?: string;
  }) =>
    apiJson<{ video: VideoRecord }>('/api/v1/videos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateVideo: (
    id: string,
    payload: {
      title?: string;
      trailId?: string | null;
      publicationState?: VideoRecord['publication_state'];
      position?: number;
    },
  ) =>
    apiJson<{ video: VideoRecord }>(`/api/v1/videos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteVideo: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/videos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  shareVideo: (id: string, accessMode: 'anyone' | 'restricted', rotate = false) =>
    apiJson<{ share: ShareLinkResult }>(`/api/v1/videos/${encodeURIComponent(id)}/share`, {
      method: 'POST',
      body: JSON.stringify({ accessMode, rotate }),
    }),
  revokeVideoShare: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/videos/${encodeURIComponent(id)}/share`, {
      method: 'DELETE',
    }),

  getPublicVideo: (token: string) =>
    apiJson<{ video: PublicVideoPayload }>(`/api/v1/public/videos/${encodeURIComponent(token)}`),
  getPublicTrail: (token: string) =>
    apiJson<{ trail: PublicTrailPayload }>(`/api/v1/public/trails/${encodeURIComponent(token)}`),

  getLibrary: () => apiJson<{ playlists: LibraryPlaylist[] }>('/api/v1/library'),
  resolveSavedLibraryItem: (itemId: string) =>
    apiJson<
      | { kind: 'video'; video: PublicVideoPayload }
      | { kind: 'trail'; trail: PublicTrailPayload }
    >(`/api/v1/library/items/${encodeURIComponent(itemId)}/resolve`),
  saveToLibrary: (payload: {
    kind: 'video' | 'trail';
    token: string;
    playlistId?: string;
    alias?: string;
  }) =>
    apiJson<{ item: PlaylistItemRecord }>('/api/v1/library/save', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createPlaylist: (title: string) =>
    apiJson<{ playlist: { id: string; title: string } }>('/api/v1/playlists', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  renamePlaylist: (id: string, title: string) =>
    apiJson<{ playlist: { id: string; title: string } }>(`/api/v1/playlists/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),
  deletePlaylist: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/v1/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updatePlaylistItem: (
    playlistId: string,
    itemId: string,
    payload: { alias?: string | null; position?: number },
  ) =>
    apiJson<{ item: PlaylistItemRecord }>(
      `/api/v1/playlists/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),
  deletePlaylistItem: (playlistId: string, itemId: string) =>
    apiJson<{ ok: boolean }>(
      `/api/v1/playlists/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' },
    ),
};
