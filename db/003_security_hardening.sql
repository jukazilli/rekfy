-- Rekfy | Migration 003: Endurecimento de segurança (links públicos, movimentação e rate limit)
-- Sem BEGIN/COMMIT explícito: executada em transação atômica por scripts/db-cli.mjs.

-- 1. Exigir v.trail_id = t.id ao resolver trilha pública (impede vazamento de vídeo movido).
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
    AND v.trail_id = t.id
    AND v.publication_state IN ('published_anyone', 'published_restricted')
  ORDER BY tsv.position ASC, v.created_at ASC;
$$;

REVOKE ALL ON FUNCTION resolve_public_trail_share(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_public_trail_share(text) TO rekfy_app;

-- 2. Trigger de limpeza: ao mover um vídeo para outra trilha (ou Sem trilha), remove
--    imediatamente sua inclusão nos links públicos da trilha anterior.
CREATE OR REPLACE FUNCTION cleanup_trail_share_videos_on_move()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.trail_id IS DISTINCT FROM NEW.trail_id AND OLD.trail_id IS NOT NULL THEN
    DELETE FROM trail_share_videos tsv
     USING trail_shares ts
     WHERE tsv.trail_share_id = ts.id
       AND ts.trail_id = OLD.trail_id
       AND tsv.video_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION cleanup_trail_share_videos_on_move() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_videos_trail_change_cleanup ON videos;
CREATE TRIGGER trg_videos_trail_change_cleanup
  AFTER UPDATE OF trail_id ON videos
  FOR EACH ROW
  EXECUTE FUNCTION cleanup_trail_share_videos_on_move();

-- 3. Tabela e função de rate limit para resolução de links públicos (anti-enumeração).
CREATE TABLE IF NOT EXISTS public_share_rate_limits (
  ip_hash text NOT NULL CHECK (char_length(ip_hash) BETWEEN 1 AND 128),
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 1 CHECK (hits >= 1),
  PRIMARY KEY (ip_hash, window_start)
);

ALTER TABLE public_share_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_share_rate_limits FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public_share_rate_limits FROM PUBLIC;

CREATE OR REPLACE FUNCTION check_public_share_rate_limit(
  p_ip_hash text,
  p_max_hits integer DEFAULT 60,
  p_window_seconds integer DEFAULT 60
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_window_start timestamptz;
  v_hits integer;
BEGIN
  IF p_ip_hash IS NULL OR char_length(p_ip_hash) = 0 OR p_window_seconds <= 0 OR p_max_hits <= 0 THEN
    RETURN false;
  END IF;

  v_window_start := to_timestamp(
    floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds
  );

  DELETE FROM public_share_rate_limits
   WHERE window_start < now() - interval '10 minutes';

  INSERT INTO public_share_rate_limits (ip_hash, window_start, hits)
  VALUES (p_ip_hash, v_window_start, 1)
  ON CONFLICT (ip_hash, window_start)
  DO UPDATE SET hits = public_share_rate_limits.hits + 1
  RETURNING hits INTO v_hits;

  RETURN v_hits <= p_max_hits;
END;
$$;

REVOKE ALL ON FUNCTION check_public_share_rate_limit(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION check_public_share_rate_limit(text, integer, integer) TO rekfy_app;
