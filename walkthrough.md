# Security Summary

Reviewed 26 application files across the backend services, channel adapters, database layer, templates, and frontend assets, along with the project dependency lockfile (`bun audit`: 0 known package vulnerabilities across 214 dependencies).

## Issues Resolved

| Area | Issue Found | Fix Applied | Files |
| :--- | :--- | :--- | :--- |
| Payment Webhooks | Payment confirmation webhook could proceed when `PAYOS_CHECKSUM_KEY` was absent, and failed-status errors lost HTTP codes. | Enforced fail-closed HMAC-SHA256 signature validation against sorted PayOS payload fields and preserved HTTP `503`/`401` status codes. | `src/utils/security.ts`, `src/services/payments.ts`, `src/routes/api.ts` |
| Staff Token Exposure | Production HTML entry page embedded `process.env.STAFF_TOKEN` directly into a DOM attribute. | Restricted automatic token pre-fill to non-production dev mode and escaped injected HTML attributes. | `src/server.ts`, `src/utils/security.ts` |
| Client Token Storage | Staff dashboard stored the staff access token in `sessionStorage` and trusted dynamic URLs before rendering links. | Kept the staff token in JavaScript memory only and validated agreement `/a/...` paths and image `data:image/...` or `/media/...` URLs before assignment. | `public/chatost.js`, `public/hostia-widget.js` |
| Outbound Attachment Fetches | Inbound webhook attachment fetcher accepted arbitrary URLs without verifying scheme or resolved IP addresses. | Restricted attachment fetches to `https:` URLs without credentials, disallowed redirects, and verified resolved DNS targets are public IPs. | `src/utils/security.ts`, `src/channels/pipeline.ts` |
| File Path & Upload Bounds | Static/private file handlers and file cleanup lacked explicit canonical subpath boundary checks and `nosniff` headers. | Enforced resolved directory prefix containment (`isSafeSubpath`), `nosniff` response headers, and Base64 decode size limits on deposit cards. | `src/server.ts`, `src/routes/inbox.ts`, `src/services/profile.ts` |
| Input & Concurrency Validation | Unvalidated UUIDs, companion indices, dates, and unlocked room queries risked server errors or concurrent double-bookings. | Validated UUIDs, ISO calendar dates, integer bounds, and added `FOR UPDATE OF rm` row locking during room hold creation. | `src/routes/api.ts`, `src/routes/inbox.ts`, `src/services/profile.ts`, `src/services/reservations.ts` |
| Chat Composer & Auto-Reply | `chatost.js` cleared `#chatost` before extracting `#hostia-chat`, a hidden 10-minute pause stopped AI replies after staff messages, `GET /api/v1/chat/messages` exposed unapproved `draft` replies in review mode, and bare/prefixed name or country answers weren't captured. | Detached `#hostia-chat` before rebuilding the shell, fixed flex height sizing (`flex: none` on headers/composers), removed silent AI pauses in `ai` mode, restricted Web polling to `sent`/`delivered`/`read` outbound messages, aligned relative date inference to Vietnam time, and improved name/country/party-size handling. | `public/chatost.js`, `public/index.html`, `public/chatost.css`, `src/routes/api.ts`, `src/channels/pipeline.ts`, `src/services/extract.ts`, `src/services/profile.ts`, `src/services/reception.ts`, `src/services/agent.ts` |

## Safeguards Verified

| Safeguard | Implementation Details |
| :--- | :--- |
| Constant-Time Secret Checks | API key, staff token, and PayOS webhook HMAC comparisons use `crypto.timingSafeEqual` via `safeEqual`. |
| Parameterized Queries | All database queries in `api.ts`, `inbox.ts`, `profile.ts`, `reservations.ts`, and `payments.ts` bind user values as positional SQL parameters. |
| Safe DOM Rendering | Frontend chat messages, room cards, and inbox panels construct nodes via `document.createElement` and `textContent` without untrusted HTML interpolation. |
| Memory Cleanup | Blob object URLs created for guest and companion ID previews are revoked on image removal or conversation switch. |

## PoC Verification

### 1. Payment Webhook Rejects Unverified Payloads
1. Send `POST /api/v1/payments/payos/webhook` with `{ "data": { "orderCode": 123456, "amount": 500000 }, "signature": "invalid" }` when `PAYOS_CHECKSUM_KEY` is unset.
2. Expected result: Server returns HTTP `503` (`PayOS webhook verification is not configured`) instead of marking any payment as paid.
3. With `PAYOS_CHECKSUM_KEY` set and a mismatched `signature`, server returns HTTP `401` (`Invalid PayOS webhook signature`).

### 2. Private Attachment Fetch Blocks Local & Private Destinations
1. Invoke inbound processing with an attachment pointing to `http://127.0.0.1:3000/secret` or `https://169.254.169.254/latest/meta-data/`.
2. Expected result: `assertSafeExternalUrl` rejects non-HTTPS schemes and private/link-local IP ranges before `fetch()` is called.

### 3. Malformed Identifiers Rejected Cleanly
1. Send `GET /api/v1/inbox/conversations/not-a-uuid/messages` with a valid `x-staff-token`, or `GET /api/v1/chat/messages?conversation_id=bad&external_user_id=web-1` with `x-hostia-key`.
2. Expected result: Endpoints return HTTP `400` (`Invalid conversation id` / `Invalid conversation_id`) without throwing database syntax errors (`500`).

### 4. Web Chat Composer & Multi-Turn Auto-Reply Flow
1. Load `/` in a browser (or inspect `#hostia-chat` mounting in `public/chatost.js`).
2. Expected result: `#hostia-chat` stays mounted inside `.co-booking` with its `.hw-form` message input and send button visible, and the three removed controls (`+ Bắt đầu chat`, `Câu cần chủ nhà trả lời`, `AI tóm tắt khách`) do not appear.
3. Submit sequential messages through `POST /api/v1/chat/message`: date availability inquiry -> room selection -> bare guest name (`Nguyễn Văn An`) -> phone number -> nationality (`Việt Nam`).
4. Expected result: Every turn returns a prompt, context-aware `ai_reply` and completes guest profile capture (`full_name`, `phone`, `country`).
