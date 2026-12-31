# BDGRAM Telegram-Parity Product Specification

## Product direction
BDGRAM is a full-featured messaging application designed to provide the familiar breadth and interaction patterns of Telegram, implemented as an independent product with original source code, original assets, and BDGRAM branding. This is a functional-parity target, not a reuse of Telegram's proprietary source code, trademarks, or exact visual assets.

## Naming
- Product: BDGRAM
- Telegram-style bot management service: Cotfather
- User-created bots: Cots
- Cot usernames must end in `Cot`.
- Only the official Cotfather account receives the official verification mark; user-created Cots do not receive it automatically.

## Core navigation
- Chats, Contacts, Calls, Stories, Settings, Search
- Chat folders, archived chats, pinned chats, unread counters, saved messages
- Responsive layouts for mobile, tablet, desktop, and web

## Messaging
- One-to-one chats, group chats, supergroups, channels, discussion threads
- Cloud-synced chat history and multi-device sessions
- Reply, quote, edit, delete, forward, pin, reactions, mentions, hashtags
- Text formatting, links, drafts, scheduled messages, silent messages
- Read receipts, typing/presence indicators, message search
- Voice messages, video messages, photos, albums, files, documents, location and contact sharing
- Stickers, emoji, GIF search, polls, quizzes
- Auto-delete timers and per-chat notification controls
- Secret chats with separately designed end-to-end encryption and device-bound keys; do not claim E2E protection for ordinary cloud chats unless implemented and audited

## Groups and channels
- Group creation, invite links, join requests, member lists
- Admin roles, granular permissions, bans, slow mode, anti-spam controls
- Topics/forum mode, pinned messages, polls, scheduled posts
- Public/private channels, subscribers, channel admins, linked discussion groups
- Reporting, moderation queues, abuse prevention and audit logs

## Calls and stories
- Voice and video calls, call history, call permissions
- Group voice/video rooms where supported by infrastructure
- Stories with audience controls, replies/reactions, expiry, archive and privacy options

## Identity, privacy and security
- User profiles, usernames, profile photos, bio and contact discovery
- Last-seen/online, phone/email visibility, profile-photo and call privacy
- Block/report, active sessions, device management, passcode/app lock
- Secure authentication, rate limits, abuse detection and account recovery
- Registration and password recovery email verification; normal login remains email + password
- User data export and account deletion controls

## Bots and Cotfather
- Cotfather: create Cot, set display name, unique username ending in Cot, avatar, description and commands
- Token creation, revocation and rotation; token secrets shown only when appropriate
- Webhook and long-polling integration, menu commands, inline interactions, group/channel permissions
- Cot directory/search, My Cots, usage analytics, delivery logs and error logs
- Bot API-compatible capabilities designed independently for BDGRAM; do not claim compatibility until implemented and tested

## Platform and infrastructure
- Web-first implementation, then Android, iOS and desktop clients
- API gateway, authentication, messaging/realtime, media, notifications and Cot services
- PostgreSQL for durable data, Redis for cache/presence/queues, object storage for media
- Push notifications, background jobs, observability, backups and disaster recovery
- Feature flags, staged rollout, automated tests, security review and load testing

## Delivery sequence
1. Verify and harden the existing web foundation.
2. Implement auth, sessions, account settings and user profiles.
3. Implement chat list, private messaging, realtime delivery and media.
4. Implement groups, channels, permissions, search, folders and saved messages.
5. Implement calls, stories, stickers, polls and advanced message actions.
6. Implement Cotfather and the Cot API.
7. Build native clients and production operations.

## Product constraints
- No buy/sell marketplace, seller/buyer onboarding, NFT trading or resale.
- Digital collectibles, if included, are for free claim, display, gifting or achievements only.
- Infrastructure-heavy services require fair-use limits and transparent operating-cost planning.
- Mark features as implemented only after working code and tests verify them.
