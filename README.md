# BDGRAM

**One App. Many Worlds.**

BDGRAM is an original, privacy-conscious messaging and digital-universe platform. It uses its own brand and identity; it does not copy Telegram's logo, proprietary code, or protected assets.

## Product principles

- Navy Blue as the primary brand theme, with Light, Dark, and System modes.
- Build a dependable messaging foundation before expanding into additional universes.
- Keep core user features free wherever practical; be transparent about real infrastructure costs and fair-use limits.
- No Buy-Sell Marketplace, seller/buyer trading system, classifieds, or direct in-app commerce marketplace.
- Users may communicate and manage their own communities through personal chats, groups, and channels.
- Digital collectibles are for claiming, collecting, displaying, gifting, and celebrating achievements—not investment or trading.
- Never claim a feature is live, secure, or tested until it has actually been implemented and verified.

## Account and authentication

- Email + password registration and login.
- Registration requires password confirmation, an 18+ confirmation, and explicit acceptance of the Terms, Privacy Policy, Community Guidelines, and relevant notices.
- Email OTP is used for registration verification and forgot-password recovery only.
- No OTP during normal login.
- Apply a shared daily email sending limit per email address across registration and password recovery; the current product requirement is at most one OTP email per address per 24-hour period.
- OTPs must be securely generated, hashed at rest, single-use, rate-limited, and expire after 24 hours. The daily limit must not prevent a user from using a still-valid OTP.
- Passwords must be securely hashed; never store plaintext passwords.

## Planned product areas

Messaging, profiles, contacts, groups, channels, stories, voice/video calls, bots and mini-apps, business communication tools, privacy and safety, cloud files, AI tools, creator tools, learning, entertainment, gaming, virtual worlds, mind/knowledge tools, reality-bridge experiences, and digital collectibles.

## Repository status

This repository is at the foundation/blueprint stage. Feature descriptions are plans, not claims of completed implementation. See [Product Scope](docs/PRODUCT_SCOPE.md) and [Technical Plan](docs/TECHNICAL_PLAN.md).

## Development approach

1. Define and review product scope and safety requirements.
2. Build the authentication and account foundation.
3. Build core messaging and community features.
4. Add media, calls, bots, and platform clients.
5. Expand into optional universes in independently testable modules.
6. Test each feature and platform before marking it complete or deploying.
