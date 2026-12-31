-- BDGRAM Cots may send messages under their own display identity.
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS sender_cot_id UUID REFERENCES cot_accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS messages_sender_cot_created_idx
  ON messages(sender_cot_id, created_at DESC)
  WHERE sender_cot_id IS NOT NULL;
