# BDGRAM Product Scope

## 1. Identity and experience

- Product name: BDGRAM
- Positioning: **One App. Many Worlds.**
- Original brand and assets; no copying of Telegram's logo, proprietary source code, or protected visual identity.
- Primary color: Navy Blue.
- Themes: Light, Dark, and System/Automatic.
- Target clients: Android first, followed by Web, iOS, and Desktop. Shared architecture should avoid locking the product to one client.

## 2. Non-negotiable commerce boundary

BDGRAM will not provide:
- Buy-Sell Marketplace or product marketplace.
- Seller/buyer accounts or trading workflows.
- Classified ads, resale listings, or a platform-operated transaction system.
- NFT trading, speculative investment features, or token-price promotion.

Users may communicate privately or through their own groups/channels. The platform does not become the broker, marketplace, escrow provider, or transaction facilitator. Community rules must prohibit scams and clarify that users are responsible for off-platform arrangements.

## 3. Registration, login, and recovery

### Registration
- Email address.
- Password and confirm-password fields.
- 18+ age confirmation and eligibility check.
- Required notices: Terms of Service, Privacy Policy, Community Guidelines, Security/Data Notice, and relevant notification/data-use disclosures.
- Separate explicit acceptance checkboxes; account creation is blocked until required agreements are accepted.
- One email OTP for registration verification.

### Login
- Email + password.
- No OTP during normal login.
- Remember-me/session controls, logout, and device/session management.
- Optional passkey or local app PIN may be explored later, but must not silently replace the agreed email/password flow.

### Forgot password
- One email OTP for password recovery.
- Shared per-address sending throttle: at most one OTP email to a given address in any 24-hour window across registration and recovery.
- OTP lifetime: 24 hours, single-use, securely generated and stored as a hash.
- A valid, unexpired OTP may be used; do not send another merely because the user requests a resend.
- Generic responses to avoid revealing whether an email address has an account.
- Recovery must invalidate relevant old sessions after a successful password reset.

### Email delivery reality
- A free email provider tier may be used for initial testing, but quotas and provider terms can change.
- Never promise unlimited free delivery. Configure provider credentials as server-side secrets, verify the sending domain, monitor quota/bounces, and provide a safe failure message.
- The daily one-email-per-address product throttle is separate from the provider's global daily quota.

## 4. Core communication

- One-to-one chats, group chats, channels, saved messages.
- Reply, forward, edit, delete, pin, copy, reactions, mentions, and message search.
- Media and file sharing, albums, voice messages, stickers, GIFs, polls, and quizzes.
- Scheduled messages, reminders, drafts, folders, archive, auto-delete, and link previews.
- Group topics, admin roles, permissions, join requests, invite links, slow mode, moderation, and ownership transfer.
- Channel posts, comments/discussion groups, reactions, scheduled posts, subscriber controls, and analytics.
- Stories with privacy controls, replies, reactions, archive, and highlights.
- Voice/video calls, group calls, screen sharing, and live streams, subject to consent and platform capability.

## 5. Profiles, contacts, and identity

- Profile photo/video, display name, username, bio, links, profile QR/share link.
- Privacy settings for online status, last seen, profile fields, stories, and contact discovery.
- Block/report controls, spam prevention, and account/session management.
- Multi-account support can be added after the first account flow is stable.

## 6. Bots, mini-apps, and community tools

- Bot creation and management, commands, API/webhooks, permissions, and analytics.
- Mini-app runtime with explicit permissions and review/safety controls.
- Business communication profiles, hours, quick replies, greeting/away messages, labels, and automation.
- These are communication and productivity tools, not a buy-sell system.

## 7. Digital collectibles (not a marketplace)

- Free claimable collectibles, badges, avatars, profile decorations, galleries, albums, and achievements.
- Distinct collectible visual palette: Neon Purple, Cyan, Luxury Gold, and Pink Galaxy.
- Ownership/provenance transparency and anti-scam protections.
- Gifting may be supported with clear confirmation and safety controls.
- No buying, selling, bidding, exchange, floor-price, investment, or NFT trading features.
- Off-chain collectibles can be free. Any future on-chain action must disclose network fees and must not be represented as guaranteed free.

## 8. Additional universes (modular roadmap)

- AI Universe: assistant, translation, study/help tools, creator assistance, meeting/document support.
- Creator Universe: art, music, animation, stories, portfolio, collaboration, analytics.
- Learning Universe: study rooms, tutor, quizzes, skill paths, knowledge library.
- Entertainment Universe: watch parties, podcast/radio rooms, events, karaoke, community experiences.
- Gaming Universe: mini-games, tournaments, avatar activities, collaborative story games.
- Virtual World: user-created rooms/worlds, avatars, community spaces, events.
- Mind/Knowledge Universe: maps, notes, idea gardens, personal knowledge spaces.
- Reality Bridge: consent-based AR learning and QR-linked experiences.
- Digital Life: notes, calendar, reminders, files, translation, journals, and personal organization.

These are roadmap areas, not current implemented features. Build them as optional modules after the messaging foundation is reliable.

## 9. Safety, privacy, and trust

- Secure password hashing, TLS, access control, secure session handling, rate limits, and audit logging for sensitive actions.
- Private-by-default settings where practical, user data export/deletion workflows, and clear retention disclosures.
- Report/block, moderation queues, anti-spam/abuse systems, and account recovery safeguards.
- End-to-end encryption must only be advertised for message types that have actually implemented and independently reviewed it.
- Do not promise screenshot prevention where the operating system cannot guarantee it.
- Never expose email OTPs, passwords, provider keys, or private user data in logs.

## 10. Delivery and verification

- Android-first implementation, with Web/iOS/Desktop planned.
- Every feature needs an implementation status, automated/manual tests, and platform coverage.
- Status labels: Planned, In Progress, Implemented, Tested, Released.
- A feature is not "live" or "complete" until the relevant tests and deployment checks pass.
- Core services must account for hosting, storage, bandwidth, email delivery, media processing, AI inference, and optional network fees. "Free to users" is a product goal, not a claim that infrastructure has no cost.
