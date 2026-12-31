# BDGRAM Implementation Status

Last updated: 2026-12-31

## Status legend
Planned · In Progress · Implemented · Tested · Released

| Area | Status | Notes |
|---|---|---|
| Product blueprint | Implemented | Product scope and technical plan documented |
| Web application shell | In Progress | Responsive Telegram-style navigation, chat list, conversation view, local demo message sending, profile sidebar, Moon/Collectibles entry points and custom-emoji tray UI added; frontend preview only, no realtime/backend persistence |
| Registration backend | Planned | Must include secure password hashing and email verification |
| Email OTP delivery | Planned | Shared per-email 24-hour limit across registration and recovery |
| Login/session backend | Planned | Email + password, no login OTP |
| Password recovery | Planned | Email OTP, one-time verification, session invalidation |
| Messaging | In Progress (frontend scaffold) | Local demo conversations and in-memory message sending work in the browser; no server persistence, realtime delivery, encryption or multi-device sync yet |
| Groups and channels | Planned | No backend yet |
| Calls and stories | Planned | No backend yet |
| Collectibles | Planned | 10,000-item concept and NFT-derived emoji/profile requirements documented; no NFT assets, 3D renderer, ownership ledger or gifting backend yet |
| AI and other universes | Planned | Modular roadmap; not implemented |
| Android/iOS/Desktop | Planned | Web-first foundation; clients not implemented |
| Production deployment | Planned | No deployment configured |

The web form in this branch is a UI scaffold only. It does not yet create accounts, send OTPs, authenticate users, or persist data. Do not deploy it as a production authentication system until backend implementation and security tests are complete.
