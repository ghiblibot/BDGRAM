# BDGRAM Cot API

BDGRAM Cots are user-owned programmable identities inside BDGRAM. A Cot owner writes their own code (Python, JavaScript/Node.js, PHP, or another language), hosts that code wherever they want, and calls the BDGRAM Cot API with the Cot token. Cotfather manages Cot identities and tokens. The optional visual Cot Builder is a separate product surface; it does not replace the API.

This is an independently implemented API inspired by the breadth and developer ergonomics of Telegram's public Bot API. BDGRAM does not use Telegram's source code, trademarks, or infrastructure. Compatibility is method-by-method and must not be claimed for methods that are not implemented and tested.

## Base URL and authentication

Base URL: `https://<your-bdgram-domain>/api/cot/v1`

Send the token as an HTTP header:

```http
Authorization: Bearer YOUR_COT_TOKEN
Content-Type: application/json
```

Tokens are shown once at creation/rotation and stored as SHA-256 hashes. Never put a token in a URL, client-side source, screenshot, or public repository. Rotate it immediately if exposed.

## Current implemented methods

| Method | HTTP | Status |
|---|---|---|
| `getMe` | GET | Implemented |
| `sendMessage` | POST | Implemented (BDGRAM conversationId + text) |
| `getUpdates` | GET | Implemented (durable message update queue + long polling, timeout up to 25 seconds) |

### getMe

`GET /getMe`

Returns the authenticated Cot identity.

### sendMessage

`POST /sendMessage`

```json
{
  "conversationId": "BDGRAM conversation UUID",
  "text": "Hello from my Cot"
}
```

The Cot owner's membership and channel role are checked. Existing direct-message block rules are enforced. Text is limited to 10,000 characters.

### getUpdates

`GET /getUpdates?offset=0&limit=100&timeout=20`

- `offset`: acknowledge and skip all queued updates with IDs lower than this value.
- `limit`: 1–100 (default 100).
- `timeout`: 0–25 seconds (default 0).
- Human-authored messages in conversations where the Cot owner is a member are queued. Messages authored by Cots are not echoed back as inbound message updates.
- The database migration `0010_cot_updates_and_webhooks.sql` must be applied before using this method.

Response shape:

```json
{
  "ok": true,
  "result": [
    {
      "update_id": 1,
      "message": {
        "message_id": "message UUID",
        "date": 1800000000,
        "chat": { "id": "conversation UUID", "type": "private" },
        "from": { "id": "user UUID", "is_bot": false, "first_name": "A user" },
        "text": "Hello",
        "content_type": "text"
      }
    }
  ]
}
```

## Full Cot API target (not yet implemented)

The complete target includes the following families. These are roadmap items, not claims of current availability:

1. **Updates and delivery:** webhook registration/deletion/info, webhook secret validation, retries/backoff, delivery logs, update filtering, update acknowledgement and replay protection.
2. **Messages:** send/edit/delete/copy/forward, chat actions, pin/unpin, scheduled and silent messages, message threads, formatting entities and link previews.
3. **Keyboards and interactions:** reply keyboards, inline keyboards, callback queries, answerCallbackQuery, force-reply, menu buttons and persistent command menus.
4. **Media and files:** photo, video, animation, audio, voice, video note, document, sticker, media groups, locations, venues, contacts, polls, file IDs, upload/download and getFile.
5. **Chats and discovery:** getChat, getChatMember, getChatAdministrators, getChatMemberCount, chat invite links, public usernames, chat photos and conversation lookup.
6. **Groups and channels:** add/remove/ban/restrict/unban members, promote/demote admins, granular rights, topics, slow mode, join requests, channel posts and linked discussions.
7. **Commands and inline:** set/get/delete commands, scopes, descriptions, inline queries/results, chosen results and deep links.
8. **Payments and games:** only if BDGRAM later defines safe, compliant first-party equivalents; no third-party payment capability is implied.
9. **Operations:** per-Cot scopes, quotas, rate limits, audit history, usage analytics, structured errors, SDKs and integration tests.

## Developer examples

Python (current methods):

```python
import requests

BASE = "https://<your-bdgram-domain>/api/cot/v1"
TOKEN = "YOUR_COT_TOKEN"
HEADERS = {"Authorization": f"Bearer {TOKEN}"}

me = requests.get(f"{BASE}/getMe", headers=HEADERS, timeout=15).json()
print(me)

# Replace with a conversation UUID the Cot owner belongs to.
requests.post(
    f"{BASE}/sendMessage",
    headers=HEADERS,
    json={"conversationId": "CONVERSATION_UUID", "text": "Hello from Python"},
    timeout=15,
).raise_for_status()

updates = requests.get(
    f"{BASE}/getUpdates",
    headers=HEADERS,
    params={"timeout": 20, "limit": 100},
    timeout=30,
).json()
print(updates)
```

JavaScript/Node.js:

```js
const base = "https://<your-bdgram-domain>/api/cot/v1";
const headers = { Authorization: `Bearer ${process.env.BDGRAM_COT_TOKEN}` };

const me = await fetch(`${base}/getMe`, { headers }).then(r => r.json());
console.log(me);

const updates = await fetch(`${base}/getUpdates?timeout=20&limit=100`, {
  headers,
}).then(r => r.json());
console.log(updates);
```

## Security and rollout rules

- Never store plaintext Cot tokens.
- Token rotation invalidates the old token; revocation blocks authentication.
- Validate ownership and role permissions on every operation, not only at Cot creation.
- Enforce request body limits, per-Cot rate limits, URL safety for future webhook delivery, and media scanning.
- Apply database migrations before enabling methods that depend on them.
- A roadmap method must remain documented as unavailable until code, migration, automated tests, and a live integration test pass.
