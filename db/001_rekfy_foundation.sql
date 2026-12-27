-- Rekfy | Migration 001: Fundação de metadados com FORCE ROW LEVEL SECURITY
-- Custódia de vídeos permanece exclusivamente no Google Drive do proprietário (ADR 009).
-- Nenhuma mídia binária, thumbnail de conteúdo ou token OAuth Google é armazenado neste banco.
-- Sem BEGIN/COMMIT explícito: executada em transação atômica por scripts/db-cli.mjs.

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 1. Vínculos de conta Google Drive (sem tokens OAuth persistidos)
CREATE TABLE IF NOT EXISTS drive_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  google_account_ref text NOT NULL CHECK (char_length(google_account_ref) BETWEEN 1 AND 255),
  root_folder_id text NOT NULL CHECK (char_length(root_folder_id) BETWEEN 1 AND 255),
  unassigned_folder_id text CHECK (unassigned_folder_id IS NULL OR char_length(unassigned_folder_id) BETWEEN 1 AND 255),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disconnected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT drive_connections_owner_account_uniq UNIQUE (owner_user_id, google_account_ref)
);

CREATE INDEX IF NOT EXISTS drive_connections_owner_idx ON drive_connections (owner_user_id);

DROP TRIGGER IF EXISTS trg_drive_connections_updated_at ON drive_connections;
CREATE TRIGGER trg_drive_connections_updated_at
  BEFORE UPDATE ON drive_connections
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Trilhas físicas do criador (1 trilha = 1 subpasta em Meu Drive/Rekfy/)
CREATE TABLE IF NOT EXISTS trails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  connection_id uuid NOT NULL REFERENCES drive_connections (id) ON DELETE RESTRICT,
  folder_id text NOT NULL CHECK (char_length(folder_id) BETWEEN 1 AND 255),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trails_connection_folder_uniq UNIQUE (connection_id, folder_id)
);

CREATE INDEX IF NOT EXISTS trails_owner_idx ON trails (owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trails_connection_idx ON trails (connection_id);

DROP TRIGGER IF EXISTS trg_trails_updated_at ON trails;
CREATE TRIGGER trg_trails_updated_at
  BEFORE UPDATE ON trails
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Metadados de vídeos (arquivo permanece no Google Drive)
CREATE TABLE IF NOT EXISTS videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  connection_id uuid NOT NULL REFERENCES drive_connections (id) ON DELETE RESTRICT,
  trail_id uuid REFERENCES trails (id) ON DELETE SET NULL,
  provider_file_id text NOT NULL CHECK (char_length(provider_file_id) BETWEEN 1 AND 255),
  resource_key text CHECK (resource_key IS NULL OR char_length(resource_key) <= 255),
  web_view_link text CHECK (web_view_link IS NULL OR web_view_link ~ '^https://'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  mime_type text NOT NULL DEFAULT 'video/webm' CHECK (char_length(mime_type) BETWEEN 3 AND 120),
  duration_ms integer NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  size_bytes bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  publication_state text NOT NULL DEFAULT 'private'
    CHECK (publication_state IN ('private', 'published_anyone', 'published_restricted', 'unavailable')),
  idempotency_key text CHECK (idempotency_key IS NULL OR char_length(idempotency_key) BETWEEN 1 AND 128),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT videos_connection_file_uniq UNIQUE (connection_id, provider_file_id)
);

CREATE INDEX IF NOT EXISTS videos_owner_idx ON videos (owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS videos_trail_pos_idx ON videos (trail_id, position, created_at);
CREATE INDEX IF NOT EXISTS videos_connection_idx ON videos (connection_id);
CREATE UNIQUE INDEX IF NOT EXISTS videos_owner_idempotency_uniq
  ON videos (owner_user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

DROP TRIGGER IF EXISTS trg_videos_updated_at ON videos;
CREATE TRIGGER trg_videos_updated_at
  BEFORE UPDATE ON videos
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Links compartilháveis opacos de vídeo (somente SHA-256 base64url do token)
CREATE TABLE IF NOT EXISTS video_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  video_id uuid NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  token_digest text NOT NULL UNIQUE CHECK (char_length(token_digest) >= 43),
  access_mode text NOT NULL DEFAULT 'anyone' CHECK (access_mode IN ('anyone', 'restricted')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS video_shares_owner_idx ON video_shares (owner_user_id);
CREATE INDEX IF NOT EXISTS video_shares_video_idx ON video_shares (video_id);

-- 5. Links compartilháveis opacos de trilha
CREATE TABLE IF NOT EXISTS trail_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  trail_id uuid NOT NULL REFERENCES trails (id) ON DELETE CASCADE,
  token_digest text NOT NULL UNIQUE CHECK (char_length(token_digest) >= 43),
  access_mode text NOT NULL DEFAULT 'anyone' CHECK (access_mode IN ('anyone', 'restricted')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS trail_shares_owner_idx ON trail_shares (owner_user_id);
CREATE INDEX IF NOT EXISTS trail_shares_trail_idx ON trail_shares (trail_id);

-- 6. Vídeos explicitamente publicados dentro de um link de trilha
CREATE TABLE IF NOT EXISTS trail_share_videos (
  trail_share_id uuid NOT NULL REFERENCES trail_shares (id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
  owner_user_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  PRIMARY KEY (trail_share_id, video_id)
);

CREATE INDEX IF NOT EXISTS trail_share_videos_owner_idx ON trail_share_videos (owner_user_id);
CREATE INDEX IF NOT EXISTS trail_share_videos_video_idx ON trail_share_videos (video_id);

-- 7. Playlists pessoais do espectador (apenas referências, sem cópias no Drive)
CREATE TABLE IF NOT EXISTS playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS playlists_owner_idx ON playlists (owner_user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_playlists_updated_at ON playlists;
CREATE TRIGGER trg_playlists_updated_at
  BEFORE UPDATE ON playlists
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 8. Itens de playlist com integridade referencial estrita (XOR)
CREATE TABLE IF NOT EXISTS playlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL,
  playlist_id uuid NOT NULL REFERENCES playlists (id) ON DELETE CASCADE,
  target_kind text NOT NULL CHECK (target_kind IN ('video_share', 'trail_share')),
  video_share_id uuid REFERENCES video_shares (id) ON DELETE CASCADE,
  trail_share_id uuid REFERENCES trail_shares (id) ON DELETE CASCADE,
  alias text CHECK (alias IS NULL OR char_length(btrim(alias)) BETWEEN 1 AND 200),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT playlist_items_target_xor CHECK (
    (target_kind = 'video_share' AND video_share_id IS NOT NULL AND trail_share_id IS NULL)
    OR
    (target_kind = 'trail_share' AND trail_share_id IS NOT NULL AND video_share_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS playlist_items_playlist_pos_idx ON playlist_items (playlist_id, position, created_at);
CREATE INDEX IF NOT EXISTS playlist_items_owner_idx ON playlist_items (owner_user_id);
CREATE INDEX IF NOT EXISTS playlist_items_video_share_idx ON playlist_items (video_share_id) WHERE video_share_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS playlist_items_trail_share_idx ON playlist_items (trail_share_id) WHERE trail_share_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_playlist_items_updated_at ON playlist_items;
CREATE TRIGGER trg_playlist_items_updated_at
  BEFORE UPDATE ON playlist_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 9. Row Level Security (ENABLE + FORCE) em todas as tabelas
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'drive_connections',
    'trails',
    'videos',
    'video_shares',
    'trail_shares',
    'trail_share_videos',
    'playlists',
    'playlist_items'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', v_table);
    EXECUTE format('REVOKE ALL ON TABLE %I FROM PUBLIC', v_table);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_table || '_owner_policy', v_table);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL '
      'USING (owner_user_id = (SELECT NULLIF(current_setting(''app.current_user_id'', true), '''')::uuid)) '
      'WITH CHECK (owner_user_id = (SELECT NULLIF(current_setting(''app.current_user_id'', true), '''')::uuid))',
      v_table || '_owner_policy',
      v_table
    );
  END LOOP;
END;
$$;

-- 10. Funções SECURITY DEFINER mínimas para leitura anônima de links ativos (sem expor owner_user_id)
CREATE OR REPLACE FUNCTION resolve_public_video_share(p_token_digest text)
RETURNS TABLE (
  share_id uuid,
  video_id uuid,
  title text,
  mime_type text,
  duration_ms integer,
  provider_file_id text,
  resource_key text,
  web_view_link text,
  access_mode text,
  publication_state text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    vs.id,
    v.id,
    v.title,
    v.mime_type,
    v.duration_ms,
    v.provider_file_id,
    v.resource_key,
    v.web_view_link,
    vs.access_mode,
    v.publication_state
  FROM video_shares vs
  JOIN videos v ON v.id = vs.video_id
  WHERE vs.token_digest = p_token_digest
    AND vs.status = 'active'
    AND v.publication_state IN ('published_anyone', 'published_restricted')
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION resolve_public_trail_share(p_token_digest text)
RETURNS TABLE (
  share_id uuid,
  trail_id uuid,
  trail_title text,
  access_mode text,
  video_id uuid,
  video_title text,
  mime_type text,
  duration_ms integer,
  provider_file_id text,
  resource_key text,
  web_view_link text,
  video_position integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    ts.id,
    t.id,
    t.title,
    ts.access_mode,
    v.id,
    v.title,
    v.mime_type,
    v.duration_ms,
    v.provider_file_id,
    v.resource_key,
    v.web_view_link,
    tsv.position
  FROM trail_shares ts
  JOIN trails t ON t.id = ts.trail_id
  JOIN trail_share_videos tsv ON tsv.trail_share_id = ts.id
  JOIN videos v ON v.id = tsv.video_id
  WHERE ts.token_digest = p_token_digest
    AND ts.status = 'active'
    AND t.status = 'active'
    AND v.publication_state IN ('published_anyone', 'published_restricted')
  ORDER BY tsv.position ASC, v.created_at ASC;
$$;

REVOKE ALL ON FUNCTION resolve_public_video_share(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION resolve_public_trail_share(text) FROM PUBLIC;

-- 11. Role de runtime restrita (NOBYPASSRLS) para Hyperdrive + Worker
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rekfy_app') THEN
    CREATE ROLE rekfy_app NOLOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;

  EXECUTE format('GRANT rekfy_app TO %I', current_user);
  GRANT USAGE ON SCHEMA public TO rekfy_app;
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    drive_connections,
    trails,
    videos,
    video_shares,
    trail_shares,
    trail_share_videos,
    playlists,
    playlist_items
  TO rekfy_app;
  GRANT EXECUTE ON FUNCTION resolve_public_video_share(text) TO rekfy_app;
  GRANT EXECUTE ON FUNCTION resolve_public_trail_share(text) TO rekfy_app;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE EXCEPTION 'Permissão insuficiente para criar ou configurar a role rekfy_app (CREATEROLE necessário).';
END;
$$;
