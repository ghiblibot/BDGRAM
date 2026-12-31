# BDGRAM Implementation Status

Last updated: 2026-12-31

## Status legend
Planned · In Progress · Implemented · Tested · Released

| Area | Status | Notes |
|---|---|---|
| Product blueprint | Implemented | Product scope, technical plan and Telegram-parity scope documented |
| Web application shell | In Progress | Responsive navy shell, navigation, local demo messages, profile sidebar, Moon/Collectibles entry points; still frontend preview |
| Dedicated PostgreSQL database | Implemented | Neon project `BDGRAM`, database `bdgram`, Singapore region; foundation migrations 0001 and 0002 applied |
| Database smoke check | Tested | Confirmed 26 public tables and all 10 checked core tables exist |
| Registration API | In Progress | Email/password, confirmation, 18+ confirmation, policy acceptance, Argon2id hashing and OTP issue route added; not end-to-end tested |
| Email verification API | In Progress | Six-digit OTP, hashed at rest, single-use, 24-hour expiry; requires configured Resend credentials |
| Shared OTP throttle | Implemented in code/schema | Transaction advisory lock and shared per-email 24-hour check across registration and password recovery |
| Login API | In Progress | Email/password only, Argon2id verify, database-backed 30-day session and HttpOnly cookie; not end-to-end tested |
| Password recovery API | In Progress | Forgot/reset endpoints and session revocation added; requires email provider and tests |
| Auth rate limits | Implemented in schema/code | Database fixed-window counters for registration, login, recovery and reset; cleanup job and IP/device throttles still needed |
| Account UI | In Progress | Registration/login/verification/recovery page added at `/account`; UI and APIs not yet verified together |
| Legal pages | Draft | Terms and Privacy pages are explicitly drafts and need operator/legal review before production |
| Persistent messaging | Planned | Current chat is local component state; no realtime delivery or encryption |
| Groups and channels | Schema groundwork | Core conversation/membership tables exist; permissions and API flows not implemented |
| Calls and stories | Schema groundwork | Tables exist; WebRTC, TURN/SFU, media and lifecycle jobs not implemented |
| Collectibles | Schema groundwork | Collection schema exists; assets, 3D renderer, ownership and gifting flows not implemented |
| Moon wallet and Premium | Schema groundwork | Ledger/subscription tables exist; payment/admin credit APIs not implemented |
| Cotfather / Cots | Schema groundwork | Cot account table exists; token lifecycle and bot API not implemented |
| Render preview deployment | Live on previous verified commit | Latest new code commits are auto-deploying; confirm latest deploy before calling the new auth code live |

## Support contact

- Public BDGRAM support email: `qx.mubin.bd@gmail.com`.
- This is a support contact only; it is not a verified transactional sender and must not be used as `EMAIL_FROM` unless the sending provider verifies it.

## Configuration blockers

- Render has `DATABASE_URL`, `APP_URL`, `OTP_PEPPER` and `SESSION_SECRET` configured.
- Transactional email is not configured. Add a verified Resend sender and `RESEND_API_KEY` plus `EMAIL_FROM` before OTP delivery can work.
- The current deployment is a preview service, not a production service.
- No successful local lint/build or browser end-to-end test has yet been completed in this environment.

## Next gates

1. Finish dependency install/build and fix any TypeScript, lint or runtime errors.
2. Configure Resend credentials and verify registration/recovery email delivery.
3. Test registration, cross-flow OTP throttling, expiry, replay rejection, login, logout and password reset.
4. Add authenticated persistent messaging, realtime delivery, privacy and moderation.
5. Implement and test groups/channels, media, calls, stories, Moon, collectibles/3D and Cots in separate milestones.
6. Complete legal documents, monitoring, backups, rate-limit cleanup, security review and production readiness before launch.
