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


## Full NFT and animated collectible system
- A dedicated NFT/Collectibles area with a polished gallery, collection pages, item detail pages, profile display and gifting.
- Animated NFT media: animated WebP, GIF, APNG, video-based loops and supported vector animation formats such as Lottie where safe and practical.
- 2D and 3D collectible experiences, including model previews, rotation, lighting, material and background effects where supported by the client device.
- Animation effects: looping, motion, transitions, glow, particles, shimmer, parallax and tap-triggered interactive states.
- Optional sound-enabled collectibles with explicit user controls, muted-by-default playback and accessibility alternatives.
- Animated profile decorations, avatars, cards, gifts, badges, stickers and collection showcases.
- An NFT/animation creation studio: upload or create artwork, arrange frames/timeline, configure motion and effects, preview, validate, optimize and publish.
- Media safety: strict file/type/size limits, malware scanning, transcoding, sandboxed animation rendering, metadata validation, moderation and fallback static previews.
- Accessibility and performance: reduced-motion preference, autoplay controls, low-bandwidth mode, battery-aware playback and graceful fallback on unsupported devices.
- Collectible metadata and ownership records must clearly distinguish BDGRAM-hosted digital collectibles from independently verifiable on-chain assets.
- Off-chain free claim/display/gifting can be supported without blockchain fees. Any future on-chain minting or transfer requires explicit network/fee disclosure and secure wallet handling.
- No buy/sell marketplace, trading, resale, seller/buyer onboarding or investment claims. NFT features are for creation, free claiming, display, gifting and achievements only.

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


## Fixed 10,000-item NFT collection and themes
- The initial BDGRAM collectible collection is planned to contain exactly 10,000 distinct NFT designs/items in total.
- Organize the collection into clearly browsable themed families:
  - Animals: dogs, cats, monkeys, other mammals, birds, reptiles, sea creatures, insects and other animal species.
  - Humans and characters: varied original fictional people, outfits, professions, fantasy looks and styles.
  - Robots: friendly, futuristic, AI-inspired, mechanical and science-fiction designs.
  - Country flags: flag-themed collectibles representing every country in the collection's supported country list, using accurate flag colors and layouts.
  - Country culture: country-inspired collectibles reflecting distinctive traditional clothing, arts, crafts, architecture, landmarks, festivals and other cultural motifs, handled respectfully and with cultural accuracy.
- The themed families together must total exactly 10,000 items; do not add items beyond the collection cap. The final per-category allocation is to be planned so every theme is represented, with country flag and culture coverage included.
- Every item must have its own unique design and stable collectible ID; avoid duplicate artwork and near-identical template variations presented as separate unique designs.
- Support both static and animated items, with animation formats, interactive effects, accessibility, performance and safety rules defined in the full NFT section above.
- Provide category, theme, country (where relevant), rarity/edition metadata and clear previews. Do not imply rarity creates financial value.
- These collectibles remain for creation, free claiming, display, gifting and achievements only. No buying, selling, trading or resale marketplace.


## Live 3D animated NFT viewing experience
- The intended premium visual experience for BDGRAM collectibles is live, real-time 3D animation, not merely a flat image or a pre-rendered rotating picture.
- Where a collectible has a 3D asset, render it as an interactive 3D model in the gallery, detail view and supported profile surfaces.
- Models should support continuous character/environment animation where applicable (for example walking, blinking, tail movement, jumping, mechanical motion, flag fabric movement and culturally themed scene effects).
- Users should be able to rotate the model freely, inspect it from different angles, zoom where supported, and interact with supported animation states.
- Support efficient real-time rendering using suitable web/native 3D technology (for example glTF/GLB assets with a WebGL/WebGPU-capable renderer where available); select fallbacks based on device capability.
- Keep animation smooth but respect reduced-motion settings, user pause controls, autoplay preferences, battery and data limits. Provide a static preview or lightweight 2D/video fallback on unsupported or low-powered devices.
- Do not label a flat image, GIF or pre-rendered video as an interactive live 3D model. Clearly identify which collectibles have true interactive 3D assets.
- The 10,000-item collection may include both true 3D animated models and other animated/static formats; the product must clearly show each item's supported media type. Do not claim all 10,000 have finished 3D animation until every asset has been created, optimized and tested.


## NFT placement across BDGRAM profiles and surfaces
- Users can add and manage their owned/claimed collectibles from their personal profile, in a familiar messaging-app profile experience.
- Profile surfaces should include a featured NFT, a collectible gallery/collection tab, and optional profile avatar frames, decorations or backgrounds where supported.
- Support adding a compact collectible card or collection preview to the user's bio/about area, with clear privacy controls and a sensible layout limit; do not silently overwrite the user's text bio.
- Allow users to pin or feature selected collectibles on their profile and choose their display order.
- Allow NFT/collectible cards to be shared in private chats, groups and channels, subject to normal message permissions and moderation rules.
- Support gifting collectibles to another user with clear confirmation and ownership-record updates; no sale or resale functionality.
- Group/channel profile surfaces may display collectibles only where the relevant owner/admin has permission to manage that surface.
- Give users per-surface visibility controls (public, contacts, members, or private where applicable), plus hide/remove controls. Respect block lists, privacy settings and moderation.
- Clearly distinguish a user's verified ownership/claim record from a decorative display or externally linked item; never imply ownership from an image alone.


## BDGRAM Moon virtual currency (Stars replacement)
- Use **BDGRAM Moon** (display name: **Moon**) as BDGRAM's own in-app virtual currency in place of Telegram Stars terminology and UI.
- Do not label this currency as Telegram Stars, use Telegram Stars branding, or imply that BDGRAM Moon is redeemable for or interchangeable with Telegram Stars.
- Users obtain Moon by purchasing it from BDGRAM administrators through a separately managed top-up/purchase flow. Admins can configure Moon packages, prices, supported payment methods and availability; actual prices and payment methods must be set by the BDGRAM owner/admin and must not be invented in code or UI.
- Provide a user Moon balance and transaction history, with clear records for purchases, admin-approved credits, spending, refunds/adjustments and timestamps.
- Provide an admin panel to review purchase requests/proofs, approve or reject them, credit Moon exactly once, configure packages and inspect an auditable transaction ledger. Enforce idempotency and role-based access so duplicate approvals cannot credit twice.
- Display Moon balance and Moon costs clearly before any user confirms a paid action. Never deduct Moon without explicit confirmation.
- Keep Moon separate from NFT ownership and from any real-money balance. Do not imply that Moon is cash, withdrawable, transferable, or has cash value unless a separately reviewed policy and compliant implementation explicitly establish that.
- Any Moon-based feature or price must be configurable; do not assume NFT purchase/trading is enabled. Existing no-marketplace/no-NFT-resale constraints remain in force.


## Premium visual language for Shop, Premium and related areas
- Give the Shop, Premium membership, Moon wallet/top-up, Gifts, NFT/Collectibles and exclusive profile customization areas a consistently polished premium visual treatment.
- Use tasteful, context-appropriate emoji and matching custom icons in section titles, navigation labels, cards, buttons and status indicators (for example 👑 Premium, 🛍️ Shop, 🌙 Moon, 💎 Exclusive, 🎁 Gifts, 🎨 Collectibles, ✨ Effects).
- Use a cohesive high-quality design system: refined gradients, subtle glow, elegant cards, clear typography, smooth micro-interactions and consistent spacing. Keep the interface readable and avoid excessive emoji or visual clutter.
- Distinguish premium-only features and prices clearly; never imply a feature is included for free when it requires a paid membership or Moon spend.
- Maintain accessibility: readable contrast, reduced-motion support, clear text labels alongside icons, and graceful rendering on low-powered devices.
- Premium styling is a visual treatment, not a claim that every item or feature is paid. Do not introduce buying/selling NFT marketplace functionality; existing restrictions remain unchanged.


## NFT-derived custom emoji system across BDGRAM
- BDGRAM's branded/custom emoji library must be created from the original 10,000-item NFT collection; do not introduce a separate unrelated character-art set for BDGRAM custom emojis.
- Curate suitable characters and motifs from the collection (animals, humans/characters, robots, country flags and country-culture designs) into usable custom emoji families. Each custom emoji must map to an approved collection asset or an explicitly designated derivative of that asset, with stable IDs and attribution/provenance metadata.
- Use these NFT-derived custom emojis consistently wherever BDGRAM offers its own emoji artwork: chat composer and emoji picker, message reactions, profile/bio decorations, group/channel titles and descriptions where supported, status labels, premium/shop surfaces, Moon-related UI, gifts, and other app surfaces.
- Where the source collectible is animated, provide an optimized animated emoji version when technically appropriate; support static fallbacks, reduced-motion preferences, autoplay controls and low-bandwidth rendering.
- Make the custom emoji picker browsable by category and searchable. Include favorites/recently used, and clearly distinguish standard device Unicode emoji from BDGRAM's own NFT-derived custom emoji assets.
- Do not imply that every one of the 10,000 NFTs automatically becomes an emoji: select and adapt assets that remain legible at emoji sizes, and preserve the original collectible as a separate full-size NFT experience.
- Premium/custom emoji access rules, if any, must be clearly disclosed and configurable. Do not silently charge Moon or require Premium to use an emoji; show any restriction and cost before confirmation.
- Keep the artwork original to BDGRAM, avoid copying third-party emoji packs, and ensure country flags/cultural motifs are accurate and respectfully represented.
