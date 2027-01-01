# BDGRAM Verification Report

Date: 2027-01-01

## Verified infrastructure

- Repository: `ghiblibot/BDGRAM`, branch `app/web-foundation`.
- Render preview service: `bdgram-web-preview`.
- Preview URL: https://bdgram-web-preview.onrender.com
- Dedicated Neon project: `BDGRAM` (`lively-mode-15772042`).
- Database: `bdgram`, default branch `main`, Singapore region.
- Foundation migration `0001_core_foundation.sql` applied successfully.
- Auth rate-limit migration `0002_auth_rate_limits.sql` applied successfully.
- Database smoke query confirmed 26 public tables and all 10 selected core tables.
- Render environment variable names include DATABASE_URL, APP_URL, OTP_PEPPER, SESSION_SECRET, RESEND_API_KEY and RESEND_FROM. Values are not exposed; verified sender status and real email delivery are not confirmed. Secret values are not printed in this report.

## Code added

- PostgreSQL connection pool and Argon2id password hashing.
- Registration, email verification, login, forgot-password, reset-password, session lookup and logout API routes.
- Shared per-email 24-hour OTP send limit across registration and password recovery, protected by a transaction-scoped advisory lock.
- OTP values are HMAC-hashed at rest, single-use and valid for 24 hours.
- Registration/login/recovery rate-limit counters.
- Account UI at `/account`.
- Draft Terms and Privacy pages.

## Additional code-audit and SQL checks (2026-12-31)

- Fixed rate-limit persistence: counters now write through an isolated PostgreSQL pool, so a rejected login/verification attempt is not rolled back with the surrounding auth transaction.
- Added OTP verification attempt limits.
- Added authenticated edit/delete operations for the sender's own text messages and reaction controls.
- Added authenticated abuse report submission from message actions, admin-only report listing/status changes and a Settings moderation panel. The admin panel requires BDGRAM_ADMIN_EMAIL.
- Added contact list/add/remove endpoints, block/unblock APIs with direct-message enforcement, abuse report submission and admin review APIs, and group/supergroup/channel member management (list/add/remove/leave and owner role changes).
- Added archive/pin/mute conversation preferences, a separate archive inbox, text-message forwarding, and poll creation/voting.
- Added per-user rate limits to message, reaction, contact-create and community-create operations. Message insert + conversation timestamp update and reaction toggles now run in transactions.
- Added case-insensitive unique indexes for user, group/channel and Cot usernames after confirming no existing collisions.
- Applied migration `0004_polls.sql` to the BDGRAM Neon database, creating `polls`, `poll_options` and `poll_votes`.
- Applied migration `0005_cot_message_identity.sql` to add Cot identity to messages.
- Applied migrations `0006_conversation_folders.sql` and `0007_folder_assignment_ownership.sql` for per-user chat folders.
- Applied migration `0008_pinned_messages.sql` and added role-checked, atomically capped pin/unpin APIs.
- Applied migration `0009_conversation_invites.sql`; invite creation, revoke, join and admin invite-list SQL shapes were smoke-tested against Neon.
- Added Cot create/list/rotate/revoke APIs, hashed bearer authentication, `getMe` and `sendMessage`; the token and message SQL shapes were smoke-tested against Neon.
- Added Moon balance/ledger API, transactional balance-checked spending, env-gated admin credit endpoint and wallet history UI; the balance and ledger SQL queries were smoke-tested against Neon.
- Added active session listing, revoke-one/revoke-other sessions and authenticated password change; session query shapes were smoke-tested against Neon.
- Added profile display-name/bio editing, cursor-based message pagination, private Saved Messages and custom chat folders; pagination and folder SQL query shapes were smoke-tested against Neon.
- Executed read-only SQL smoke checks for conversation/archive queries, community member queries, poll listing/voting, message lists, reactions, direct-chat lookup, contact lookup and block checks; all returned successfully.
- Verified that the three case-insensitive username indexes exist in the BDGRAM database.
- Render production builds completed successfully for the typed rate-limit fixes and the subsequent messaging transaction/contact/community code. The latest build also removed a misleading hardcoded database-health label. Latest CI run 53088897494 passed audit, ESLint and production build. The newest package-pinning commit is queued for deployment and must be checked before calling it Live. The React hook dependency warning has been fixed.
- The CI audit initially identified vulnerable transitive PostCSS versions (moderate + high). Added a PostCSS 8.5.35 override; the subsequent CI audit and Render install both reported 0 vulnerabilities.
- Next.js 15.5.31 is pinned and its Render production build completed successfully. The official Next.js security release identifies 15.5.31 as the patched 15.x line.
- Added baseline browser security headers and a GitHub Actions workflow for dependency audit, ESLint and production build. CI run 53006990057 passed all checks with zero dependency advisories.
- The first CI build exposed import-time DATABASE_URL access. Database pool creation is now lazy; a subsequent CI build passed without production secrets.

## Not yet verified / blocked

- Render has `RESEND_API_KEY` and `RESEND_FROM` variable names configured, but sender-domain verification and actual OTP delivery are not confirmed.
- `BDGRAM_ADMIN_EMAIL` must be configured before admin Moon credits can be issued. Payment checkout/packages are not implemented.
- Latest implementation commit `13f8ec1b87c44130c4e7e8753a071bd410f59872` passed GitHub CI run `53091098976` and is Live on Render deployment `dep-dcrj2i7iq4ic73ecapsg`.
- No end-to-end account flow test has been run (registration, OTP email delivery, verification, login, logout, password recovery).
- No security review has been completed; auth implementation is an initial vertical slice, not production-certified.
- Direct text messaging is database-backed with reply/forward/edit/delete, reactions, polls, archive/pin/mute, read markers and cursor pagination. PostgreSQL LISTEN/NOTIFY event streaming is now implemented for new messages with a 30-second refresh fallback; it still needs load testing and does not replace full delivery/read receipts or distributed push infrastructure.
- Media storage/upload and 24-hour stories now have backend APIs and basic web UI, but real browser upload/download and story flows have not been end-to-end tested. No E2E encryption, WebRTC/TURN/SFU calls, Moon payment checkout, 3D NFT asset pipeline/viewer, full Cotfather compatibility (commands, updates, webhooks, inline mode), or native mobile clients are complete. Community management and polls are basic web/API features.
- Legal pages are drafts, not approved legal documents.

## Release rule

Do not open public registration or describe BDGRAM as production-ready until the latest build is green, transactional email is configured, auth flows pass automated and manual tests, and the remaining security, privacy, abuse-prevention, backup and operational controls are reviewed.


## Latest verification (2027-01-01)

- GitHub CI run 53091098976: success (dependency audit, ESLint, production build).
- Render deployment dep-dcrj2i7iq4ic73ecapsg: Live.
- Neon storage bucket bdgram-media: exists and is private.
- Render environment variable names include AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION and S3_BUCKET_NAME. Secret values are not recorded in this report.
- Storage CORS is configured by the app on first upload to allow only APP_URL. The CORS request and an actual browser upload have not yet been verified.
- No end-to-end registration, OTP, media, story, call or payment test has been completed with a verified account.
