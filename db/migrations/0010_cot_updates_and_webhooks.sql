-- Cot update queue: durable inbound events for long polling and webhook delivery.
ALTER TABLE cot_accounts
  ADD COLUMN IF NOT EXISTS webhook_secret_hash TEXT,
  ADD COLUMN IF NOT EXISTS webhook_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS webhook_last_error TEXT,
  ADD COLUMN IF NOT EXISTS webhook_last_delivery_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS allowed_updates TEXT[] NOT NULL DEFAULT ARRAY['message']::TEXT[];

CREATE TABLE IF NOT EXISTS cot_updates (
  update_id BIGSERIAL PRIMARY KEY,
  cot_id UUID NOT NULL REFERENCES cot_accounts(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cot_updates_cot_update_idx ON cot_updates(cot_id, update_id);

-- Human-authored messages become inbound Cot updates for Cots whose owner is
-- a member of the destination conversation. Cot-authored messages do not echo.
CREATE OR REPLACE FUNCTION bdgram_enqueue_cot_message_update()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  chat_record RECORD;
  sender_record RECORD;
  update_payload JSONB;
BEGIN
  IF NEW.sender_cot_id IS NOT NULL OR NEW.deleted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT c.id, c.kind, c.title, c.username
    INTO chat_record
    FROM conversations c WHERE c.id = NEW.conversation_id;

  SELECT u.id, u.display_name, u.username
    INTO sender_record
    FROM users u WHERE u.id = NEW.sender_id;

  update_payload := jsonb_build_object(
    'message',
    jsonb_build_object(
      'message_id', NEW.id,
      'date', floor(extract(epoch FROM NEW.created_at))::BIGINT,
      'chat', jsonb_strip_nulls(jsonb_build_object(
        'id', chat_record.id,
        'type', CASE WHEN chat_record.kind = 'direct' THEN 'private'
                     WHEN chat_record.kind = 'channel' THEN 'channel'
                     ELSE 'group' END,
        'title', chat_record.title,
        'username', chat_record.username
      )),
      'from', jsonb_strip_nulls(jsonb_build_object(
        'id', sender_record.id,
        'is_bot', false,
        'first_name', sender_record.display_name,
        'username', sender_record.username
      )),
      'text', CASE WHEN NEW.kind = 'text' THEN NEW.body ELSE NULL END,
      'content_type', NEW.kind
    )
  );

  INSERT INTO cot_updates(cot_id, payload)
  SELECT ca.id, update_payload
    FROM cot_accounts ca
    JOIN conversation_members cm
      ON cm.conversation_id = NEW.conversation_id
     AND cm.user_id = ca.owner_id
   WHERE ca.revoked_at IS NULL
     AND (ca.webhook_enabled OR 'message' = ANY(ca.allowed_updates));

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS messages_enqueue_cot_update ON messages;
CREATE TRIGGER messages_enqueue_cot_update
AFTER INSERT ON messages
FOR EACH ROW EXECUTE FUNCTION bdgram_enqueue_cot_message_update();
