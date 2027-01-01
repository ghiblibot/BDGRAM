# BDGRAM Implementation Status

Last updated: 2027-01-01

## Status legend
Planned · In Progress · Implemented · Tested · Released

| Area | Status | Notes |
|---|---|---|
| Product blueprint | Implemented | Product scope, technical plan and Telegram-parity scope documented |
| Web application shell | Implemented (web beta) | Responsive navy shell, account-aware chat UI, settings, profile sidebar, Moon/Collectibles placeholders; not a full Telegram replacement yet |
| Dedicated PostgreSQL database | Implemented | Neon project `BDGRAM`, database `bdgram`, Singapore region; migrations 0001–0009 applied |
| Database smoke check | Tested | Confirmed 26 public tables and all 10 checked core tables exist |
| Registration API | Implemented, email-blocked | Email/password confirmation, 18+ confirmation, policy acceptance, Argon2id; Resend sender configuration is still required and no end-to-end signup test has passed |
| Email verification API | Implemented, email-blocked | Six-digit OTP, HMAC-hashed, single-use, 24-hour expiry; verification attempts are rate-limited; requires configured Resend credentials; code accepts `RESEND_FROM` (the current Render key) or `EMAIL_FROM` |
| Shared OTP throttle | Implemented in code/schema | Transaction advisory lock and shared per-email 24-hour check across registration and password recovery |
| Login API | Implemented, unverified end-to-end | Email/password only, Argon2id verify, database-backed 30-day session and HttpOnly cookie; requires live account-flow tests |
| Password recovery API | Implemented, unverified end-to-end | Forgot/reset endpoints and session revocation added; requires email provider and tests |
| Auth rate limits | Implemented in code/schema | Independent rate-limit pool ensures denied attempts persist outside rolled-back auth transactions; registration/login/recovery/reset/verification limits included; retention cleanup remains |
| Account UI | In Progress | Registration/login/verification/recovery page at `/account`; settings now support profile display name/username/bio editing, password change and active-session management; end-to-end email/auth tests remain |
| Legal pages | Draft | Terms and Privacy pages are explicitly drafts and need operator/legal review before production |
| Persistent messaging | In Progress / API-backed | Direct chats, persistent text send/history, reply, text forwarding, edit/delete, reactions, polls/voting, archive, pin, mute, cursor-based history pagination, pinned messages, Saved Messages, custom chat folders, read markers and 5-second polling; not realtime, attachments or end-to-end encrypted |
| Contacts | Implemented basic | Authenticated contact list, add by verified username, search and remove; contact sync/import remain |
| Blocking and reporting | Implemented basic | Block/unblock and direct-message enforcement; authenticated abuse reports, admin report list/status API and Settings review panel are implemented; admin panel requires BDGRAM_ADMIN_EMAIL; appeals remain |
| Groups and channels | Implemented basic management | Create group/supergroup/channel, list/add/remove members, leave, owner role assignment, role-checked expiring invite links and channel posting permissions; topics, advanced moderation and public discovery remain |

| Calls and stories | Schema groundwork | Tables exist; WebRTC, TURN/SFU, media and lifecycle jobs not implemented |
| Collectibles | Schema groundwork | Collection schema exists; assets, 3D renderer, ownership and gifting flows not implemented |
| Moon wallet and Premium | Implemented basic ledger | Balance, transaction history, safe spend and admin credit endpoint; payment packages, checkout, refunds and Premium subscription purchase remain |
| Cotfather / Cots | Implemented basic slice | Create/list/rotate/revoke Cot accounts, one-time hashed bearer tokens, `getMe` and `sendMessage`; commands, updates, webhooks, inline mode, group/channel controls and analytics remain |
| Render preview deployment | Auto-deploying | Latest source changes are deploying; only mark live after checking the exact latest deployment ID |

## Support contact

- Public BDGRAM support email: `qx.mubin.bd@gmail.com`.
- This is a support contact only; it is not a verified transactional sender and must not be used as `EMAIL_FROM` unless the sending provider verifies it.

## Latest code-audit fixes (2026-12-31)

- Fixed auth rate-limit persistence so failed/denied attempts are not lost when the auth transaction rolls back. Rate limiting uses a small isolated PostgreSQL pool to avoid exhausting the main transaction pool.
- Added rate limiting to email OTP verification attempts.
- Added authenticated message edit/delete endpoints and UI controls for a user's own messages.
- Added chat list/unread refresh during polling and fixed the resulting React hook dependency warning.
- Added case-insensitive unique indexes for user, group/channel and Cot usernames; checked that no case-insensitive duplicates existed before applying indexes to the BDGRAM database.
- Added contact list/add/remove, block/unblock management and community member APIs for add/remove/leave and owner role assignment; channel subscriber posting is restricted by role and direct messages respect blocks.
- Added archive/unarchive, pin/unpin, mute/unmute controls with a separate archived inbox.
- Added Cot account management with one-time token generation/rotation/revocation and initial authenticated `getMe`/`sendMessage` API methods; Cot messages carry a separate sender identity. API limitations are documented in `docs/COTFATHER_API.md`.
- Added Moon balance/history UI, advisory-lock-protected spending, and an admin-credit endpoint gated by `BDGRAM_ADMIN_EMAIL`.
- Added active-session listing/revocation and authenticated password changes; changing the password revokes other device sessions while preserving the current session.
- Added profile display-name and bio editing alongside username updates.
- Added cursor-based message history pagination, preserving loaded older messages during refresh.
- Added a private Saved Messages conversation and a one-tap save action for text messages.
- Added custom chat folders with per-user assignments, All/Unfiled/folder filters, and chat-level folder selection.
- Added per-conversation pinned messages with owner/admin/moderator permissions and an atomic 50-pin cap.
- Added expiring/use-limited community invite links with hashed tokens, revoke controls and join flow.
- Added authenticated message/user abuse reports with reason validation, per-user limits, admin-only report listing and status review endpoints.
- Added text message forwarding with membership checks and poll creation/voting (single-choice and multiple-choice) backed by new `polls`, `poll_options` and `poll_votes` tables in migration 0004.
- Added per-user rate limits to message sends, edits, deletes, reactions, contact creation and community creation. Message+conversation timestamp writes and reaction toggles are transactional.
- Ran read-only SQL smoke checks for conversation lists, archived filters, member lists, polls, poll votes, message lists, reactions, direct-chat lookup, contacts and block checks against the deployed BDGRAM schema.

## Dependency and release checks

- Next.js is pinned to 15.5.31, the patched 15.x release.
- Baseline browser security headers are configured (nosniff, frame denial, strict referrer policy, COOP/CORP and restricted Permissions Policy).
- GitHub Actions CI runs dependency audit, ESLint and a production build on pushes and pull requests to the foundation branch. Latest CI run passed all three checks.
- Database pools are now created lazily at first request, allowing CI builds to complete without exposing production DATABASE_URL secrets.
- The CI and Render installs now report 0 dependency vulnerabilities after overriding the transitive PostCSS dependency to 8.5.35. The override is patch-level; Next.js remains on 15.5.31.
- A committed lockfile is not currently present, so dependency resolution is not fully reproducible.

## Configuration blockers

- Render has `DATABASE_URL`, `APP_URL`, `OTP_PEPPER` and `SESSION_SECRET` configured.
- Render has `RESEND_API_KEY` and `RESEND_FROM` variable names configured. The sender identity/domain verification and real OTP delivery have not been verified; do not treat registration email as production-ready until a real test succeeds.
- Set `BDGRAM_ADMIN_EMAIL` to the verified BDGRAM admin account before the admin Moon-credit endpoint can be used.
- The current deployment is still the `bdgram-web-preview` Render service, not a dedicated production service.
- Browser end-to-end tests with a verified account remain outstanding; latest CI run 53091098976 passed dependency audit, ESLint and production build.

## Latest implementation update (2027-01-01)

- Created the private Neon Object Storage bucket `bdgram-media` and configured server-only S3 credentials on Render. No storage credential is sent to the browser.
- Added authenticated media upload, verification, download and delete APIs. Supported MIME signatures are checked before an object is promoted to an immutable verified key. Per-user quota is 2 GB and per-file limit is 100 MB.
- Added chat attachment UI for images, video, audio and PDF. Upload uses short-lived presigned URLs; app-origin CORS is configured by the storage adapter on first upload. Real browser upload/download has not yet been exercised.
- Added PostgreSQL LISTEN/NOTIFY event streaming for newly sent text and media messages, with a 30-second refresh fallback. This is not a full distributed push service and needs load testing.
- Added 24-hour Stories APIs and web UI for photo/video, contacts/everyone visibility, view tracking and deletion.
- Latest commit `13f8ec1b87c44130c4e7e8753a071bd410f59872` is Live on Render; CI run `53091098976` passed audit, lint and production build.

## Remaining release gates

1. Complete real authenticated browser tests for registration/login, chat delivery, media upload/download and stories.
2. Verify the Resend sender domain and test OTP delivery/recovery with a real mailbox.
3. Provision a dedicated production Render service and configure production domain, backups, monitoring and incident response.
4. Implement calls with a TURN/SFU service, end-to-end encrypted secret chats, device sync, and remaining group/channel moderation/discovery features.
5. Finish Moon checkout/payment provider integration, NFT artwork/3D asset pipeline and Cotfather runtime/API compatibility.
6. Finalize legal documents with qualified review and complete an independent security/privacy review before public launch.

A green build proves the code compiles; it does not prove all runtime integrations or product features are complete.
