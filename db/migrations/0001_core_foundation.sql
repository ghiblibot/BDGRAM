-- BDGRAM PostgreSQL foundation schema
-- Apply with a reviewed migration runner after DATABASE_URL is configured.
-- UUID generation uses pgcrypto. Never store plaintext passwords or OTPs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE conversation_kind AS ENUM ('direct','group','supergroup','channel','saved');
CREATE TYPE conversation_role AS ENUM ('owner','admin','moderator','member','subscriber');
CREATE TYPE message_kind AS ENUM ('text','photo','video','audio','voice','document','sticker','gif','poll','system');
CREATE TYPE otp_purpose AS ENUM ('registration','password_reset');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  email_normalized TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  username TEXT UNIQUE,
  birth_date DATE,
  is_adult_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified_at TIMESTAMPTZ,
  bio TEXT NOT NULL DEFAULT '',
  avatar_media_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  disabled_at TIMESTAMPTZ,
  CONSTRAINT users_email_normalized_lower CHECK (email_normalized = lower(email_normalized)),
  CONSTRAINT users_username_format CHECK (username IS NULL OR username ~ '^[A-Za-z0-9_]{5,32}$')
);
CREATE INDEX users_display_name_idx ON users USING gin (to_tsvector('simple', display_name));

CREATE TABLE policy_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  policy_key TEXT NOT NULL CHECK (policy_key IN ('terms','privacy','community_guidelines','security_notice')),
  policy_version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, policy_key, policy_version)
);

CREATE TABLE email_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_normalized TEXT NOT NULL,
  purpose otp_purpose NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT otp_expiry_after_creation CHECK (expires_at > created_at)
);
CREATE INDEX email_otps_email_created_idx ON email_otps(email_normalized, created_at DESC);
-- Enforce the one-send-per-24-hours rule atomically in a transaction/advisory lock
-- shared across BOTH purposes. Application code must never bypass this check.

CREATE TABLE user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  device_label TEXT,
  ip_hash TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX user_sessions_user_idx ON user_sessions(user_id, created_at DESC);

CREATE TABLE user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_label TEXT NOT NULL,
  platform TEXT NOT NULL,
  push_token_hash TEXT,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, device_label)
);

CREATE TABLE user_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(blocker_id, blocked_id),
  CHECK(blocker_id <> blocked_id)
);

CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind conversation_kind NOT NULL,
  title TEXT,
  username TEXT UNIQUE,
  description TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE conversation_members (
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role conversation_role NOT NULL DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  muted_until TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  pinned_at TIMESTAMPTZ,
  last_read_message_id UUID,
  PRIMARY KEY(conversation_id, user_id)
);
CREATE INDEX conversation_members_user_idx ON conversation_members(user_id, joined_at DESC);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
  kind message_kind NOT NULL DEFAULT 'text',
  body TEXT,
  reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  forwarded_from_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ,
  edited_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (body IS NOT NULL OR kind <> 'text')
);
CREATE INDEX messages_conversation_created_idx ON messages(conversation_id, created_at DESC);
CREATE INDEX messages_sender_created_idx ON messages(sender_id, created_at DESC);

ALTER TABLE conversation_members
  ADD CONSTRAINT conversation_members_last_read_fk
  FOREIGN KEY(last_read_message_id) REFERENCES messages(id) ON DELETE SET NULL;

CREATE TABLE message_reactions (
  message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reaction_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(message_id, user_id, reaction_key)
);

CREATE TABLE media_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  storage_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  byte_size BIGINT NOT NULL CHECK(byte_size >= 0),
  checksum_sha256 TEXT,
  width INTEGER,
  height INTEGER,
  duration_ms INTEGER,
  moderation_state TEXT NOT NULL DEFAULT 'pending' CHECK(moderation_state IN ('pending','approved','rejected','quarantined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE message_media (
  message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_objects(id) ON DELETE RESTRICT,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  PRIMARY KEY(message_id, media_id)
);

CREATE TABLE stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_objects(id) ON DELETE RESTRICT,
  caption TEXT,
  visibility TEXT NOT NULL DEFAULT 'contacts' CHECK(visibility IN ('everyone','contacts','close_friends')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX stories_user_expiry_idx ON stories(user_id, expires_at DESC);

CREATE TABLE story_views (
  story_id UUID NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(story_id, viewer_id)
);

CREATE TABLE user_contacts (
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contact_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id, contact_user_id),
  CHECK(owner_id <> contact_user_id)
);

CREATE TABLE abuse_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved','dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- BDGRAM Moon: auditable ledger; balance is derived from entries, not user-editable.
CREATE TABLE moon_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL CHECK(amount <> 0),
  entry_type TEXT NOT NULL CHECK(entry_type IN ('admin_credit','purchase','spend','refund','gift_sent','gift_received','adjustment')),
  reference_id UUID,
  note TEXT,
  created_by_admin UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX moon_ledger_user_created_idx ON moon_ledger(user_id, created_at DESC);

-- NFT inventory is for display, claim and gifting only. No marketplace/trading tables.
CREATE TABLE collectibles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_number INTEGER NOT NULL UNIQUE CHECK(collection_number BETWEEN 1 AND 10000),
  category TEXT NOT NULL CHECK(category IN ('animal','human','robot','country_flag','country_culture','other')),
  name TEXT NOT NULL,
  country_code CHAR(2),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  media_id UUID REFERENCES media_objects(id) ON DELETE SET NULL,
  animation_format TEXT CHECK(animation_format IS NULL OR animation_format IN ('glb','gltf','webp','gif','apng','mp4','lottie')),
  is_animated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_collectibles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collectible_id UUID NOT NULL REFERENCES collectibles(id) ON DELETE RESTRICT,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  acquired_by TEXT NOT NULL CHECK(acquired_by IN ('claim','gift','achievement','admin_grant')),
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  gifted_from UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX user_collectibles_owner_idx ON user_collectibles(owner_id, acquired_at DESC);

CREATE TABLE profile_collectible_slots (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_collectible_id UUID NOT NULL REFERENCES user_collectibles(id) ON DELETE CASCADE,
  placement TEXT NOT NULL CHECK(placement IN ('avatar_frame','bio_feature','profile_gallery','decoration')),
  sort_order SMALLINT NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id, user_collectible_id, placement)
);

-- BDGRAM custom emoji must reference a curated original collectible asset.
CREATE TABLE custom_emojis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collectible_id UUID NOT NULL REFERENCES collectibles(id) ON DELETE RESTRICT,
  shortcode TEXT NOT NULL UNIQUE,
  static_media_id UUID REFERENCES media_objects(id) ON DELETE SET NULL,
  animated_media_id UUID REFERENCES media_objects(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE cot_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE CHECK(username ~ '^[A-Za-z0-9_]+Cot$'),
  description TEXT NOT NULL DEFAULT '',
  token_hash TEXT NOT NULL,
  token_rotated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  webhook_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE premium_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','active','expired','cancelled')),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Calls/signalling records only; media transport must use WebRTC + a TURN/SFU service.
CREATE TABLE calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  initiated_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  call_type TEXT NOT NULL CHECK(call_type IN ('audio','video','group')),
  status TEXT NOT NULL DEFAULT 'ringing' CHECK(status IN ('ringing','active','ended','missed','rejected')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE call_participants (
  call_id UUID NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ,
  left_at TIMESTAMPTZ,
  PRIMARY KEY(call_id, user_id)
);
