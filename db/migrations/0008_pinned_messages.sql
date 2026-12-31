CREATE TABLE IF NOT EXISTS pinned_messages (
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  pinned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  pinned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(conversation_id,message_id)
);
CREATE INDEX IF NOT EXISTS pinned_messages_recent_idx ON pinned_messages(conversation_id,pinned_at DESC);
