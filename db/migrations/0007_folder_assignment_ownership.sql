-- Scope each conversation-folder assignment to its owner.
ALTER TABLE conversation_folder_items ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
UPDATE conversation_folder_items fi SET user_id=f.user_id FROM conversation_folders f WHERE f.id=fi.folder_id AND fi.user_id IS NULL;
ALTER TABLE conversation_folder_items ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE conversation_folders ADD CONSTRAINT conversation_folders_id_user_unique UNIQUE(id,user_id);
ALTER TABLE conversation_folder_items DROP CONSTRAINT IF EXISTS conversation_folder_items_pkey;
ALTER TABLE conversation_folder_items ADD CONSTRAINT conversation_folder_items_pkey PRIMARY KEY(user_id,conversation_id);
ALTER TABLE conversation_folder_items ADD CONSTRAINT conversation_folder_items_folder_owner_fk FOREIGN KEY(folder_id,user_id) REFERENCES conversation_folders(id,user_id) ON DELETE CASCADE;
