# BDGRAM COTFATHER — Initial API Reference

This is an initial BDGRAM Cot API slice. It is **not** full Telegram Bot API compatibility.

## Create and manage a Cot

Use the signed-in BDGRAM web app → **Cots** to create a Cot. Its token is displayed once. Copy it immediately; the database stores only a SHA-256 hash.

- Rotate token: invalidates the previous token and displays a new one once.
- Revoke: immediately disables API authentication.
- Usernames must end in `Cot`.

## Authentication

Send the token in the HTTP Authorization header:

`Authorization: Bearer YOUR_COT_TOKEN`

Never put a token in a URL, browser query string, screenshot, or public repository. If exposed, rotate it immediately.

## Supported methods

### GET /api/cot/v1/getMe

Returns the authenticated Cot identity.

### POST /api/cot/v1/sendMessage

JSON body:

```json
{
  "conversationId": "BDGRAM conversation UUID",
  "text": "Hello from my Cot"
}
```

The Cot owner must already be a member of the destination conversation. Channel posting follows the owner's channel role. Direct-message block rules are enforced. Text is limited to 10,000 characters.

## Not implemented yet

- getUpdates / long polling / webhook delivery
- command registry, command menus and inline mode
- callback buttons, keyboards and rich media
- group/channel administration and Cot-specific permissions
- webhook signing, retry queue, delivery logs and analytics
- file upload, media send and bot deep links

Do not treat this API slice as production-complete bot infrastructure until those capabilities and automated integration tests are added.