# API & WebSocket Reference

Base URL: `/api`

## Standard Response Headers

| Header | Description |
| :--- | :--- |
| `X-Request-Id` | Correlation ID echoed from request header or generated UUID |
| `X-RateLimit-Limit` | Maximum requests allowed in the current sliding window |
| `X-RateLimit-Remaining` | Remaining requests in the current sliding window |
| `X-RateLimit-Reset` | Unix timestamp (seconds) when the window resets |
| `Retry-After` | Seconds to wait before retrying (present on `429`) |
| `X-Cache` | `HIT` or `MISS` on cached stats/history endpoints |
| `X-Idempotency-Replayed` | `true` when response is replayed from idempotency cache |

## Authentication

Protected endpoints require:
```http
Authorization: Bearer <accessToken>
```

Logging out revokes the access token in Redis until its remaining expiry and clears the user's refresh token in MongoDB.

---

## REST Endpoints

### Health & Observability
- `GET /api/health` — Overall dependency status and RabbitMQ queue depths.
- `GET /api/health/live` — Liveness probe (`200`).
- `GET /api/health/ready` — Readiness probe (`200` when healthy, `503` otherwise).
- `GET /api/metrics` — Prometheus exposition format metrics.

### Auth (`/api/auth`) — Rate limit: `40 / 15m` per IP
- `POST /api/auth/register` — Create user account (`{ name, email, password }`).
- `POST /api/auth/login` — Authenticate and receive `{ accessToken, refreshToken, user }`.
- `GET /api/auth/github` — Redirect to GitHub OAuth.
- `GET /api/auth/github/callback` — Exchange GitHub OAuth code for session tokens.
- `POST /api/auth/refresh` — Rotate access token (`{ refreshToken }`).
- `POST /api/auth/logout` *(auth)* — Revoke current access token and clear refresh token.

### Code Reviews (`/api/review`)
- `POST /api/review/submit` *(auth, plan rate limit, idempotency, validated)*
  - Body: `{ code, language, type: "manual" | "pr" }`
  - `200`: Cache hit (`{ status: true, cacheHit: true, reviewId, score, issues, correlationId }`).
  - `202`: Enqueued for worker (`{ status: true, cacheHit: false, reviewId, correlationId }`).
- `POST /api/review/refactor` *(auth, plan rate limit, validated)*
  - Body: `{ code, language, issues? }`
  - Returns `{ success: true, refactoredCode }`. Protected by circuit breaker (`503` when open).
- `GET /api/review/history` *(auth, cached 2m)* — Last 10 completed reviews.
- `GET /api/review/stats` *(auth, cached 5m)* — Weekly average score and review count.
- `GET /api/review/:reviewId` *(auth)* — Full review record (owner only).

### GitHub Integration (`/api/github`)
- `POST /api/github/pr` *(auth, plan rate limit, idempotency, validated)*
  - Body: `{ prUrl }` (e.g. `https://github.com/owner/repo/pull/42`).
  - Returns `200` on cache hit or `202` when queued.
- `POST /api/github/webhook` — Receives GitHub `pull_request` webhooks. Verified via `x-hub-signature-256` when `GITHUB_WEBHOOK_SECRET` is configured.

### Organizations (`/api/org`)
- `POST /api/org/create` *(auth, validated)* — Create org (`{ name, slug }`, lowercase alphanumeric + hyphens).
- `GET /api/org/my-orgs` *(auth)* — List organizations the caller belongs to.
- `GET /api/org/:id` *(auth)* — Organization details and members.
- `POST /api/org/:orgId/invite` *(auth, owner/admin)* — Email invite (`{ email }`), rejects existing members and duplicate invites.
- `POST /api/org/join/:token` *(auth)* — Accept invite token and invalidate org stats cache.
- `GET /api/org/:id/stats` *(auth, cached 5m)* — Single-aggregation member review stats.

### Billing (`/api/billing`)
- `POST /api/billing/create-order` *(auth, idempotency)* — Create Razorpay order (`{ plan: "pro" | "team" }`).
- `POST /api/billing/verify` *(auth)* — Verify payment signature with constant-time HMAC comparison and invalidate cached user plan.
- `POST /api/billing/webhook` — Raw-body verified Razorpay webhook (`payment.captured`).

### Admin Operations (`/api/ops`) — Requires `role: "admin"`
- `GET /api/ops/queues` — Message and consumer counts for `review_queue`, `review_retry_queue`, and `review_dlq`.
- `POST /api/ops/dlq/replay` — Requeue DLQ messages (`{ limit?: 1..100 }`).
- `GET /api/ops/reviews/failed` — List failed reviews (`?limit=1..100`).
- `POST /api/ops/internal/review-event` — Internal worker callback protected by `x-internal-secret` header.

---

## Socket.IO Events

Connect with optional JWT handshake auth:
```js
io(SOCKET_URL, { withCredentials: true, auth: { token: accessToken } });
```

### Client → Server
| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `join` | `userId` | Joins personal notification room (prefers verified JWT `userId`) |
| `room:join` | `{ roomId, user }` | Joins collaborative room, persists presence in Redis, syncs latest editor snapshot |
| `room:code-change` | `{ roomId, code, language }` | Stores latest state in Redis and broadcasts to peers |
| `room:cursor-move` | `{ roomId, cursor }` | Broadcasts cursor updates |
| `room:chat-message` | `{ roomId, message }` | Broadcasts sanitized chat message (max 2000 chars) |
| `room:trigger-review` | `{ roomId }` | Notifies room peers that analysis started |

### Server → Client
| Event | Payload | Trigger |
| :--- | :--- | :--- |
| `review:<reviewId>` | `{ reviewId, status, score?, issues?, errorReason?, cacheHit, processingTimeMs }` | Worker outcome via Redis Pub/Sub |
| `room:review:<reviewId>` | Same as above | Broadcast to collaborative rooms |
| `room:users` | `User[]` | Presence change |
| `room:user-joined` | `User` | New peer joined |
| `room:code-update` | `{ code, language, senderId }` | Peer edit or initial state sync |
| `room:cursor-update` | `{ socketId, user, cursor }` | Peer cursor update |
| `room:new-chat` | `{ id, user, message, timestamp }` | New room chat message |
| `room:review-started` | — | Peer triggered review |
