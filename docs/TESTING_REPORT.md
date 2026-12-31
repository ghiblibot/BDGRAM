# BDGRAM Verification Report

Date: 2026-12-31

## Verified infrastructure

- Repository: `ghiblibot/BDGRAM`, branch `app/web-foundation`.
- Render preview service: `bdgram-web-preview`.
- Preview URL: https://bdgram-web-preview.onrender.com
- Dedicated Neon project: `BDGRAM` (`lively-mode-15772042`).
- Database: `bdgram`, default branch `main`, Singapore region.
- Foundation migration `0001_core_foundation.sql` applied successfully.
- Auth rate-limit migration `0002_auth_rate_limits.sql` applied successfully.
- Database smoke query confirmed 26 public tables and all 10 selected core tables.
- Render environment variables now include DATABASE_URL, APP_URL, OTP_PEPPER and SESSION_SECRET. Secret values are not printed in this report.

## Code added

- PostgreSQL connection pool and Argon2id password hashing.
- Registration, email verification, login, forgot-password, reset-password, session lookup and logout API routes.
- Shared per-email 24-hour OTP send limit across registration and password recovery, protected by a transaction-scoped advisory lock.
- OTP values are HMAC-hashed at rest, single-use and valid for 24 hours.
- Registration/login/recovery rate-limit counters.
- Account UI at `/account`.
- Draft Terms and Privacy pages.

## Not yet verified / blocked

- Resend is not configured: `RESEND_API_KEY` and `EMAIL_FROM` are still required. OTP emails cannot be delivered until these are configured.
- Latest auth code commit `3e20170ef0a0cd7e32dce8221424e61f682def32` completed a successful Next.js production build on Render. Its deployment was still marked `update_in_progress` at the time of this report. The preceding commit `261be49163b48734ee5bd2d8d4498aea874b4637` was deployed Live.
- No end-to-end account flow test has been run.
- No security review has been completed; auth implementation is an initial vertical slice, not production-certified.
- Current root messaging shell remains local demo data, not persistent or realtime messaging.
- No E2E encryption, group/channel management APIs, media storage, WebRTC/TURN/SFU calls, stories, Moon payment APIs, 3D assets/renderer, Cotfather runtime, or native mobile clients are complete.
- Legal pages are drafts, not approved legal documents.

## Release rule

Do not open public registration or describe BDGRAM as production-ready until the latest build is green, transactional email is configured, auth flows pass automated and manual tests, and the remaining security, privacy, abuse-prevention, backup and operational controls are reviewed.
