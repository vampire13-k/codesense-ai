# System Architecture

This document describes the runtime architecture, data flows, reliability patterns, and scaling model of CodeSense AI.

## High-Level Topology

```mermaid
flowchart TB
    Client["React + Monaco SPA"] -->|HTTPS / REST + Idempotency-Key| API["Express API Replicas (Node.js)"]
    Client <-->|WebSocket / Socket.IO| API

    API --> Middleware["Helmet · CORS · Request-ID · Rate Limiter · JWT Auth · Validation"]
    Middleware --> Redis[("Redis 7\nCache · Rate Limit · Idempotency · Revocation · Pub/Sub · Room State")]
    Middleware --> Mongo[("MongoDB 7\nUsers · Reviews · Organizations")]
    Middleware -->|Publisher Confirms| RMQ_EX["RabbitMQ Exchange\ncodesense.review.exchange"]

    RMQ_EX -->|review.submit| Q_MAIN["review_queue"]
    Q_MAIN --> Worker["Worker Pool\n(prefetch = WORKER_CONCURRENCY)"]

    Worker --> CB["Circuit Breaker + Timeout"]
    CB --> Groq["Groq LLM API"]
    Worker -->|Retry with Exp. Backoff TTL| RMQ_RETRY["codesense.retry.exchange\nreview_retry_queue"]
    RMQ_RETRY -->|TTL Expired| RMQ_EX
    Worker -->|Exhausted / Poison| RMQ_DLX["codesense.dlx\nreview_dlq"]

    Worker -->|Cache Write-Through + Invalidate| Redis
    Worker -->|Persist Result & Telemetry| Mongo
    Worker -->|Publish Outcome| RedisPub["Redis Pub/Sub\ncodesense:events:review"]
    RedisPub --> API

    API -.->|Redis Socket.IO Adapter| API
    Prom["Prometheus"] -->|Scrape /api/metrics| API
```

---

## Component Responsibilities

### 1. API Gateway (`server/src/app.js`, `server/server.js`)
- Applies HTTP security headers via `helmet`, disables `x-powered-by`, and caps JSON request bodies at `REQUEST_BODY_LIMIT` (`256kb` default).
- Preserves raw request bodies for HMAC webhook verification on `/api/billing/webhook` and `/api/github/webhook`.
- Assigns or propagates `X-Request-Id` on every request for end-to-end log and queue correlation.
- Uses structured JSON logging with automatic redaction of sensitive keys (`password`, `authorization`, `token`, `secret`, `signature`, `apiKey`, `cookie`).
- Implements graceful shutdown on `SIGTERM` / `SIGINT`: stops accepting HTTP connections, closes Socket.IO, RabbitMQ, Redis, and MongoDB within `SHUTDOWN_TIMEOUT_MS` (15s default).

### 2. Redis Data Plane (`server/src/config/redis.js`, `server/src/services/cache.service.js`)
Redis serves six distinct roles with clear keyspace isolation and TTLs:

| Key Pattern | Purpose | Default TTL |
| :--- | :--- | :--- |
| `review:cache:<sha256>` | Content-addressed code review result cache | `86400s` (24h) |
| `stats:user:<userId>` | Aggregated weekly user score trend cache | `300s` (5m) |
| `history:user:<userId>` | Recent 10 completed reviews cache | `120s` (2m) |
| `stats:org:<orgId>` | Organization member stats aggregation cache | `300s` (5m) |
| `user:plan:<userId>` | User subscription tier lookup for rate limiting | `300s` (5m) |
| `ratelimit:<limiter>:<id>` | Sorted-set sliding-window timestamps | Window duration |
| `idempotency:<actor>:<method>:<url>:<key>` | Cached HTTP response for safe client retries | `86400s` (24h) |
| `idempotency:...:lock` | Atomic in-flight lock (`SET NX EX`) | `30s` |
| `auth:revoked:<sha256(token)>` | Revoked JWT access token blacklist on logout | Remaining JWT TTL |
| `room:<roomId>:users` | Active room presence hash (`socketId -> user`) | `21600s` (6h) |
| `room:<roomId>:state` | Latest collaborative editor code & language | `21600s` (6h) |
| `codesense:events:review` | Pub/Sub channel for worker → API review events | Transient |

**Degraded-mode resilience**: If `REDIS_URL` is unset or Redis is temporarily unreachable, the server stays operational using in-memory fallbacks for rate limiting, idempotency, and room state, while cache lookups cleanly become misses.

### 3. Review Submission & Content-Addressed Caching
1. Request passes `authMiddleWare`, `reviewPlanRateLimiter`, `idempotencyMiddleware`, and `validateBody(validateReviewSubmission)`.
2. `submitReview` normalizes line endings (`\r\n` → `\n`), trims outer whitespace, lowercases `language` and `type`, and computes a SHA-256 `contentHash`.
3. **Cache HIT**: If `review:cache:<contentHash>` exists in Redis, a completed `Review` document is persisted with `cacheHit: true`, `processingTimeMs: 0`, user stats/history caches are invalidated, and the API responds immediately with HTTP `200`.
4. **Cache MISS**: A `pending` `Review` document is saved with `contentHash` and `correlationId`, published to RabbitMQ with publisher confirms (`waitForConfirms`), and the API responds with HTTP `202`.
5. If queue dispatch fails, the `Review` document is transitioned to `failed` with `errorReason`, preventing orphaned `pending` records.

### 4. RabbitMQ Messaging Topology (`server/src/config/rabbitmq.js`)
Three durable direct exchanges and three durable queues handle reliability, retries, and poison messages:

| Exchange | Queue | Routing Key | Role |
| :--- | :--- | :--- | :--- |
| `codesense.review.exchange` | `review_queue` | `review.submit` | Primary work queue consumed by workers |
| `codesense.retry.exchange` | `review_retry_queue` | `review.retry` | Delay queue using per-message `expiration` TTL; dead-letters back to `codesense.review.exchange` |
| `codesense.dlx` | `review_dlq` | `review.dead` | Dead Letter Queue storing exhausted or unparseable jobs for inspection and replay |

**Retry backoff schedule** (`BASE_RETRY_DELAY_MS = 2000`, `MAX_RETRY_ATTEMPTS = 3`):
- Attempt 1 fails → published to `review_retry_queue` with TTL `2000ms` (attempt 2).
- Attempt 2 fails → published to `review_retry_queue` with TTL `4000ms` (attempt 3).
- Attempt 3 fails → published to `review_dlq`, MongoDB status set to `failed`, user notified over WebSocket.
- Unparseable JSON poison messages skip retries and go straight to `review_dlq`.

All publishes use confirm channels (`createConfirmChannel`) and `persistent: true` delivery mode. If the AMQP connection drops, automatic reconnect runs every 5 seconds until shutdown.

### 5. Worker Pipeline & Circuit Breaker (`server/worker.js`, `server/src/utils/circuitBreaker.js`)
- Consumes up to `WORKER_CONCURRENCY` messages concurrently via `channel.prefetch()`.
- Wraps Groq LLM requests in both a timeout guard (`LLM_TIMEOUT_MS`, default `45000ms`) and a three-state circuit breaker:
  - `CLOSED`: Requests flow normally; consecutive failures increment `failureCount`.
  - `OPEN`: After `failureThreshold` failures (default 5), calls fail fast with `CircuitOpenError` for `resetTimeoutMs` (default `30000ms`), protecting the upstream provider from retry storms.
  - `HALF_OPEN`: After cooldown, allows a single probe call. Success resets to `CLOSED`; failure immediately re-opens.
- On completion: saves `score`, `issues`, `processingTimeMs`, `retryCount` to MongoDB, populates `review:cache:<contentHash>`, invalidates user caches, acks the message, and emits outcome via Redis Pub/Sub.
- On shutdown (`SIGTERM` / `SIGINT`): cancels the consumer tag, waits up to 20s for in-flight jobs to settle, then closes RabbitMQ, Redis, and MongoDB.

### 6. Real-Time Gateway & Security (`server/src/config/socket.js`)
- Attaches `@socket.io/redis-adapter` using dedicated publisher/subscriber clients so broadcasts reach clients connected to any API replica.
- Verifies optional handshake JWTs against `JWT_ACCESS_SECRET` and checks the Redis revocation list.
- Replaces the legacy unauthenticated client-emittable `review:completed` socket event with an internal Redis Pub/Sub channel (`codesense:events:review`). When Redis Pub/Sub is unavailable, workers fall back to `POST /api/ops/internal/review-event`, authenticated via constant-time comparison against `INTERNAL_EVENT_SECRET`.
- Persists collaborative room presence and latest editor snapshot in Redis so late joiners immediately sync code and language.

### 7. Rate Limiting & Idempotency
- **Rate Limiter (`server/src/middleware/rateLimit.middleware.js`)**: Redis sorted-set sliding window log (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`, `PEXPIRE`). Emits standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` headers.
  - Auth endpoints (`/register`, `/login`, `/refresh`): `40 req / 15m` per IP.
  - General API (`/api/*`): `120 req / 1m` per user/IP.
  - Review & PR endpoints: tiered hourly quota by plan (`free`: 20/hr, `pro`: 200/hr, `team`: 1000/hr).
- **Idempotency (`server/src/middleware/idempotency.middleware.js`)**: Clients send `Idempotency-Key` on mutating endpoints (`/api/review/submit`, `/api/github/pr`, `/api/billing/create-order`). Concurrent duplicates receive `409 Conflict`; completed duplicates replay the stored response with `X-Idempotency-Replayed: true`.

### 8. Database Indexing & Query Efficiency
- `Review` schema indexes: `{ userId: 1 }`, `{ status: 1 }`, `{ contentHash: 1 }`, `{ correlationId: 1 }`, and compound `{ userId: 1, status: 1, createdAt: -1 }`.
- `getOrgStats` executes a single MongoDB `$in` aggregation across all organization member IDs instead of per-member N+1 queries, then caches the result in Redis for 5 minutes.

### 9. Security Controls
- Helmet security headers on all HTTP responses.
- Constant-time HMAC-SHA256 verification (`crypto.timingSafeEqual`) for Razorpay and GitHub webhooks.
- Access token `jti` claims + Redis revocation on logout.
- Role-based access control (`requireRole("admin")`) protecting `/api/ops/*` queue inspection and replay endpoints.
- Strict input validation on review submissions, refactor requests, GitHub PR URLs, and organization slugs.
- Log redaction prevents tokens, passwords, secrets, and signatures from appearing in stdout/stderr logs.

### 10. Observability (`server/src/utils/metrics.js`, `monitoring/prometheus.yml`)
Prometheus metrics exposed at `GET /api/metrics`:
- `http_requests_total{method, route, status}` (counter)
- `http_request_duration_seconds{method, route, status}` (histogram)
- `rate_limit_blocked_total{limiter}` (counter)
- `cache_requests_total{namespace, result}` (counter)
- `reviews_submitted_total{type, language, mode}` (counter)
- `reviews_enqueue_failed_total{type}` (counter)
- `worker_jobs_total{status}` (counter)
- `worker_job_duration_seconds{status}` (histogram)
- `circuit_breaker_state{breaker}` (gauge: `1` = OPEN, `0` = CLOSED/HALF_OPEN)
- `socketio_connected_clients` (gauge)
- `process_uptime_seconds`, `process_resident_memory_bytes`, `nodejs_heap_used_bytes`
