-- Rekfy | Migration 002: Referência segura ao token de link salvo na biblioteca pessoal
-- Armazenado exclusivamente na linha de playlist_items protegida por FORCE ROW LEVEL SECURITY
-- do próprio espectador, permitindo reabrir /v/:token e /t/:token em "Minha biblioteca".

ALTER TABLE playlist_items
  ADD COLUMN IF NOT EXISTS share_token text
    CHECK (share_token IS NULL OR char_length(share_token) BETWEEN 16 AND 128),
  ADD COLUMN IF NOT EXISTS resolved_title text
    CHECK (resolved_title IS NULL OR char_length(resolved_title) <= 200);

CREATE UNIQUE INDEX IF NOT EXISTS playlist_items_uniq_video_share
  ON playlist_items (playlist_id, video_share_id)
  WHERE video_share_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS playlist_items_uniq_trail_share
  ON playlist_items (playlist_id, trail_share_id)
  WHERE trail_share_id IS NOT NULL;
