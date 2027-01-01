ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS avatar_media_id uuid REFERENCES media_objects(id) ON DELETE SET NULL;
