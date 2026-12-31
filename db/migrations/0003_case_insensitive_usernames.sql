-- Enforce case-insensitive uniqueness for public usernames.
-- Existing duplicates were checked before applying this migration.
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique
  ON users (lower(username))
  WHERE username IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS conversations_username_lower_unique
  ON conversations (lower(username))
  WHERE username IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS cot_accounts_username_lower_unique
  ON cot_accounts (lower(username));
