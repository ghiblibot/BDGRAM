# BDGRAM Technical Plan

## Current repository state

- Repository: ghiblibot/BDGRAM
- Active implementation branch: `app/web-foundation`
- A Next.js web preview and dedicated Neon PostgreSQL database now exist.
- Core schema migrations are applied. Initial auth API/UI code is present, but OTP email delivery and end-to-end auth testing remain blocked on email-provider configuration.
- The Render service is a preview deployment, not a production release.

## Architecture direction

Use a modular, API-first architecture with clear boundaries between clients and backend services. Select concrete frameworks only after checking the hosting target, operational cost, and maintainability.

### Proposed logical modules

1. Identity: registration, login, email verification, password reset, sessions, devices.
2. User/Profile: profile, privacy preferences, contacts, blocks, reports.
3. Messaging: conversations, messages, reactions, attachments, delivery/read state.
4. Communities: groups, channels, roles, moderation, invite links.
5. Realtime: presence, typing, notifications, calls/signaling.
6. Media: upload authorization, object storage, thumbnails, retention.
7. Collectibles: off-chain claim/display/gifting only; no trading or marketplace.
8. Universe modules: AI, creator, learning, entertainment, games, virtual spaces.
9. Admin/Trust: abuse reports, moderation tools, audit events, operational dashboards.

## Authentication security requirements

- Use a maintained password hashing algorithm (Argon2id preferred; otherwise a properly configured modern password hash).
- Never store plaintext passwords or OTP values.
- Generate cryptographically random OTPs; store only a hash and metadata.
- Enforce a database-backed, atomic 24-hour send limit per normalized email address, shared across registration and forgot-password flows.
- OTP validity: 24 hours; single use; invalidate after successful verification.
- Apply IP/device abuse throttles in addition to the per-email limit.
- Do not reveal whether an email is registered in forgot-password responses.
- Email provider API keys and database secrets must be environment variables or managed secrets, never committed to Git.
- Use HTTPS/TLS, secure cookies or appropriately protected tokens, CSRF protection where cookie sessions are used, and strict server-side authorization.

## Suggested implementation sequence

### Phase 0 — Product foundation
- Product scope, boundaries, threat model, architecture decision records, feature registry.
- Repository contribution and environment setup.

### Phase 1 — Authentication vertical slice
- Database schema and migrations.
- Registration form with password confirmation, 18+ confirmation, and required policy acceptance.
- Email OTP send/verify with the shared daily throttle and 24-hour expiry.
- Login with email/password only.
- Forgot-password OTP and password reset.
- Tests for expiry, replay, rate limits, cross-flow limits, password hashing, and policy acceptance.

### Phase 2 — Messaging foundation
- User discovery, contacts, one-to-one conversations, message persistence, pagination, read receipts, attachments.
- Realtime delivery and offline notification strategy.
- Block/report and privacy enforcement.

### Phase 3 — Groups and channels
- Membership, roles, permissions, moderation, join requests, invite links, topics, channel posts, discussions.

### Phase 4 — Media and calls
- Secure upload/download, quotas, media processing, voice/video signaling, call lifecycle and permissions.

### Phase 5 — Optional universes
- Add each universe behind independent modules/feature flags with separate tests and resource budgets.

## Quality gates

- Unit tests for business rules and security-critical code.
- Integration tests for database, email provider, and realtime flows.
- End-to-end tests for registration, login, password recovery, chat, group, and channel flows.
- Accessibility, localization, responsive UI, and performance checks.
- Dependency/security scanning and secret scanning.
- No production deployment until environment variables, migrations, backups, monitoring, and rollback plan are ready.

## Feature status convention

Maintain a feature registry with one status per feature and client platform:
- Planned
- In Progress
- Implemented
- Tested
- Released

Do not mark features complete based only on a design or code stub.
