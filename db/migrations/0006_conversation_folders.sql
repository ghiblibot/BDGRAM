-- User-owned conversation folders (Telegram-style custom chat lists)
CREATE TABLE IF NOT EXISTS conversation_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  position SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS conversation_folders_user_name_lower_unique
  ON conversation_folders(user_id,lower(name));
CREATE TABLE IF NOT EXISTS conversation_folder_items (
  folder_id UUID NOT NULL REFERENCES conversation_folders(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(folder_id,conversation_id)
);
CREATE INDEX IF NOT EXISTS conversation_folder_items_conversation_idx
  ON conversation_folder_items(conversation_id);
