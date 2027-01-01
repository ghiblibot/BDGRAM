# BDGRAM deployment and configuration

## Current service
- Render web service: bdgram-web-preview
- URL: https://bdgram-web-preview.onrender.com
- Branch: app/web-foundation
- Runtime: Node.js 22
- Build: npm install && npm run build
- Start: npm start
- Database: dedicated Neon project BDGRAM, database bdgram

## Required environment variables

| Variable | Purpose | Current note |
|---|---|---|
| DATABASE_URL | Neon PostgreSQL connection string | Configured in Render |
| APP_URL | Canonical app URL | Configured in Render |
| OTP_PEPPER | HMAC pepper for OTP hashes | Configured in Render |
| SESSION_SECRET | Session-related secret/config | Configured in Render |
| RESEND_API_KEY | Resend transactional email API key | Name is present in Render; delivery not end-to-end tested |
| RESEND_FROM | Verified Resend sender, e.g. BDGRAM <no-reply@your-verified-domain> | Name is present; sender domain verification not confirmed |
| BDGRAM_ADMIN_EMAIL | Exact email of the BDGRAM admin account; gates Moon admin credits and abuse-report review | Not configured at last audit |

Never paste secret values into GitHub, source files, issues or chat. Set them in Render Environment.

## Media storage (not yet configured)

BDGRAM has media_objects and message_media tables, but upload, delivery and moderation are not complete. The connected Cloudflare account returned an explicit R2-disabled response (HTTP 403: enable R2 in the Cloudflare Dashboard), so no bucket or credentials currently exist. The intended storage adapter is Cloudflare R2. Enable R2 in the Cloudflare Dashboard first (this may require accepting Cloudflare's R2 billing terms), provision a private bucket and scoped S3 credentials, then configure:
- R2_ACCOUNT_ID
- R2_ACCESS_KEY_ID
- R2_SECRET_ACCESS_KEY
- R2_BUCKET
- R2_PUBLIC_BASE_URL only if a deliberately public delivery hostname is configured

Keep the bucket private by default. Do not enable public object access until signed/authenticated delivery and moderation policy are in place. Configure bucket CORS for the BDGRAM origin and only the required upload methods/headers. Do not put R2 credentials in the browser.

## Calls and realtime
- Realtime text delivery needs a WebSocket-capable service or managed pub/sub and a tested fan-out design. Current UI polling is a fallback, not realtime.
- Calls need STUN/TURN plus an SFU/Realtime service, abuse controls, call signaling and connectivity tests. No call feature should be presented as working until a real two-device test passes.

## Payments and Moon
Moon credit must be reconciled against a verified payment provider webhook before real-money top-ups are enabled. Do not credit Moon from a browser-only success callback. No payment gateway is currently configured.

## Release checklist
- Verified Resend sender and successful registration/recovery email tests.
- BDGRAM_ADMIN_EMAIL set to the intended admin account and verified.
- Private media bucket, signed upload/download, file scanning/moderation, limits and two-user media tests.
- WebSocket delivery, reconnect/backoff, ordering and multi-device tests.
- Calls tested across two devices and restrictive networks.
- Payment provider webhook signature validation, idempotency and reconciliation.
- Legal documents reviewed and approved.
- Backup/restore drill, monitoring, abuse response and security review.
- CI, production build, health endpoint and end-to-end browser suite all green.

The preview deployment is not a production launch.