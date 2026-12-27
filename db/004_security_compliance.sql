-- Rekfy | Migration 004: Endurecimento de segurança, privacidade e performance da biblioteca
-- Sem BEGIN/COMMIT explícito: executada em transação atômica por scripts/db-cli.mjs.

-- 1. Remove tokens opacos brutos salvos em texto puro na tabela playlist_items.
--    Os itens continuam vinculados por video_share_id / trail_share_id e resolvidos
--    no servidor via funções SECURITY DEFINER autenticadas.
UPDATE playlist_items
   SET share_token = NULL
 WHERE share_token IS NOT NULL;

-- 2. Otimiza check_public_share_rate_limit evitando DELETE em toda requisição.
--    Executa limpeza probabilística (~2% das chamadas).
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

  IF random() < 0.02 THEN
    DELETE FROM public_share_rate_limits
     WHERE window_start < now() - interval '10 minutes';
  END IF;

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

-- 3. Lista itens salvos na biblioteca pessoal do usuário autenticado sem N+1 e sem expor share_token.
CREATE OR REPLACE FUNCTION list_user_playlist_items()
RETURNS TABLE (
  id uuid,
  playlist_id uuid,
  target_kind text,
  alias text,
  resolved_title text,
  "position" integer,
  share_active boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    pi.id,
    pi.playlist_id,
    pi.target_kind,
    pi.alias,
    pi.resolved_title,
    pi."position",
    CASE
      WHEN pi.target_kind = 'video_share' THEN EXISTS (
        SELECT 1
          FROM video_shares vs
          JOIN videos v ON v.id = vs.video_id
         WHERE vs.id = pi.video_share_id
           AND vs.status = 'active'
           AND v.publication_state IN ('published_anyone', 'published_restricted')
      )
      WHEN pi.target_kind = 'trail_share' THEN EXISTS (
        SELECT 1
          FROM trail_shares ts
          JOIN trails t ON t.id = ts.trail_id
          JOIN trail_share_videos tsv ON tsv.trail_share_id = ts.id
          JOIN videos v ON v.id = tsv.video_id
         WHERE ts.id = pi.trail_share_id
           AND ts.status = 'active'
           AND t.status = 'active'
           AND v.trail_id = t.id
           AND v.publication_state IN ('published_anyone', 'published_restricted')
      )
      ELSE false
    END AS share_active
  FROM playlist_items pi
  WHERE pi.owner_user_id = (SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  ORDER BY pi.position ASC, pi.created_at ASC;
$$;

REVOKE ALL ON FUNCTION list_user_playlist_items() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION list_user_playlist_items() TO rekfy_app;

-- 4. Resolve um item salvo específico da biblioteca pessoal do usuário autenticado
--    sem armazenar nem trafegar o token bruto do link compartilhado.
CREATE OR REPLACE FUNCTION resolve_saved_playlist_item(p_item_id uuid)
RETURNS TABLE (
  target_kind text,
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
  publication_state text,
  video_position integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_item record;
BEGIN
  v_uid := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
  IF v_uid IS NULL OR p_item_id IS NULL THEN
    RETURN;
  END IF;

  SELECT pi.target_kind, pi.video_share_id, pi.trail_share_id
    INTO v_item
    FROM playlist_items pi
   WHERE pi.id = p_item_id
     AND pi.owner_user_id = v_uid
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_item.target_kind = 'video_share' THEN
    RETURN QUERY
      SELECT
        'video_share'::text,
        vs.id,
        NULL::uuid,
        NULL::text,
        vs.access_mode,
        v.id,
        v.title,
        v.mime_type,
        v.duration_ms,
        v.provider_file_id,
        v.resource_key,
        v.web_view_link,
        v.publication_state,
        0::integer
      FROM video_shares vs
      JOIN videos v ON v.id = vs.video_id
      WHERE vs.id = v_item.video_share_id
        AND vs.status = 'active'
        AND v.publication_state IN ('published_anyone', 'published_restricted')
      LIMIT 1;
  ELSIF v_item.target_kind = 'trail_share' THEN
    RETURN QUERY
      SELECT
        'trail_share'::text,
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
        v.publication_state,
        tsv.position
      FROM trail_shares ts
      JOIN trails t ON t.id = ts.trail_id
      JOIN trail_share_videos tsv ON tsv.trail_share_id = ts.id
      JOIN videos v ON v.id = tsv.video_id
      WHERE ts.id = v_item.trail_share_id
        AND ts.status = 'active'
        AND t.status = 'active'
        AND v.trail_id = t.id
        AND v.publication_state IN ('published_anyone', 'published_restricted')
      ORDER BY tsv.position ASC, v.created_at ASC;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION resolve_saved_playlist_item(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_saved_playlist_item(uuid) TO rekfy_app;
