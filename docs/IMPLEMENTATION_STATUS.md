# BDGRAM Implementation Status

Last updated: 2026-12-31

## Status legend
Planned · In Progress · Implemented · Tested · Released

| Area | Status | Notes |
|---|---|---|
| Product blueprint | Implemented | Product scope and technical plan documented |
| Web application shell | In Progress | Responsive Telegram-style navigation, chat list, conversation view, local demo message sending, profile sidebar, Moon/Collectibles entry points and custom-emoji tray UI added; frontend preview only, no realtime/backend persistence |
| Core database schema | In Progress | PostgreSQL migration drafted for users, policies, OTP records, sessions/devices, contacts, conversations, messages, reactions, media, stories, reports, Moon ledger, collectibles/custom emoji, Cots, Premium and call signalling; migration not yet applied to a live database |\n| Registration backend | Planned | Schema groundwork exists; API, password hashing, email delivery and security tests still required |
| Email OTP delivery | Planned | Shared per-email 24-hour limit across registration and recovery |
| Login/session backend | Planned | Email + password, no login OTP |
| Password recovery | Planned | Email OTP, one-time verification, session invalidation |
| Messaging | In Progress (frontend scaffold + schema) | Local demo conversations and in-memory message sending work in the browser; no server persistence, realtime delivery, encryption or multi-device sync yet |
| Groups and channels | In Progress (schema groundwork) | Conversation/member tables support group/channel foundations; APIs, permissions and realtime delivery not implemented |
| Calls and stories | In Progress (schema groundwork) | Story and call records exist in migration; upload, expiry jobs, WebRTC, TURN/SFU and UI flows not implemented |
| Collectibles | In Progress (schema groundwork) | 10,000-item concept and NFT-derived emoji/profile requirements documented; no NFT assets, 3D renderer, ownership ledger or gifting backend yet |
| AI and other universes | Planned | Modular roadmap; not implemented |
| Android/iOS/Desktop | Planned | Web-first foundation; clients not implemented |
| Production deployment | In Progress (preview only) | Render preview service exists; current commit deployment must be checked; not production-ready |

The web form in this branch is a UI scaffold only. It does not yet create accounts, send OTPs, authenticate users, or persist data. Do not deploy it as a production authentication system until backend implementation and security tests are complete.
