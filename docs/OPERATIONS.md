# Operations Runbook

## Prerequisites & Local Stack

Start the full infrastructure stack (MongoDB, Redis, RabbitMQ, API server, worker, and Prometheus):

```bash
cp server/.env.example server/.env
# Fill in GROQ_API_KEY, JWT secrets, and INTERNAL_EVENT_SECRET
docker compose up --build -d
```

Service endpoints:
- API Server: `http://localhost:3000`
- RabbitMQ Management UI: `http://localhost:15672`
- Prometheus UI: `http://localhost:9090`
- Redis: `localhost:6379`
- MongoDB: `localhost:27017`

---

## Environment Variables

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `3000` | HTTP server port |
| `NODE_ENV` | No | `development` | Runtime environment (`production` enables reconnect loops and hides error stacks) |
| `SERVICE_NAME` | No | `codesense-api` | Service identifier included in JSON logs |
| `LOG_LEVEL` | No | `info` | Minimum log level (`debug`, `info`, `warn`, `error`) |
| `MONGODB_URI` | Yes | — | MongoDB connection string (`MONGO_URI` also supported) |
| `MONGO_MAX_POOL_SIZE` | No | `20` | Maximum Mongoose connection pool size |
| `MONGO_MIN_POOL_SIZE` | No | `2` | Minimum Mongoose connection pool size |
| `REDIS_URL` | Recommended | — | Redis connection URI (omit to run in single-node degraded mode) |
| `CACHE_TTL_SECONDS` | No | `86400` | Review content cache TTL |
| `STATS_CACHE_TTL_SECONDS` | No | `300` | User/org stats cache TTL |
| `HISTORY_CACHE_TTL_SECONDS` | No | `120` | Review history cache TTL |
| `ROOM_STATE_TTL_SECONDS` | No | `21600` | Collaborative room state TTL |
| `RABBITMQ_URL` | Yes | — | AMQP broker URI |
| `WORKER_CONCURRENCY` | No | `2` | Concurrent jobs per worker process (`prefetch`) |
| `MAX_RETRY_ATTEMPTS` | No | `3` | Maximum job attempts before Dead Letter Queue |
| `BASE_RETRY_DELAY_MS` | No | `2000` | Initial exponential backoff delay |
| `JWT_ACCESS_SECRET` | Yes | — | Secret signing key for access tokens |
| `JWT_REFRESH_SECRET` | Yes | — | Secret signing key for refresh tokens |
| `JWT_ACCESS_EXPIRY` | No | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRY` | No | `7d` | Refresh token TTL |
| `INTERNAL_EVENT_SECRET` | Recommended | — | Shared secret for worker-to-API HTTP event fallback |
| `SOCKET_SERVER_URL` | No | `http://localhost:3000` | API URL used by HTTP fallback |
| `GROQ_API_KEY` | Yes | — | Groq LLM API key |
| `GROQ_MODEL` | No | `llama-3.3-70b-versatile` | LLM model name |
| `LLM_TIMEOUT_MS` | No | `45000` | Per-call LLM timeout |
| `LLM_BREAKER_THRESHOLD` | No | `5` | Consecutive failures before opening circuit breaker |
| `LLM_BREAKER_RESET_MS` | No | `30000` | Cooldown before `HALF_OPEN` probe |
| `GITHUB_WEBHOOK_SECRET` | Recommended | — | Enables HMAC-SHA256 `x-hub-signature-256` verification |
| `RAZORPAY_WEBHOOK_SECRET` | Billing | — | Required for `/api/billing/webhook` signature verification |
| `REQUEST_BODY_LIMIT` | No | `256kb` | Maximum JSON body size |
| `SHUTDOWN_TIMEOUT_MS` | No | `15000` | Forced exit timeout during graceful shutdown |

Generate strong secrets locally:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit `.env`, API keys, certificates, or real tokens. Verify with `git status` and `git diff --cached` before pushing.

---

## Health Probes

| Endpoint | Purpose | Success | Failure |
| :--- | :--- | :---: | :---: |
| `GET /api/health/live` | Kubernetes liveness probe (process alive) | `200` | — |
| `GET /api/health/ready` | Readiness probe (MongoDB, RabbitMQ, Redis if configured) | `200` | `503` |
| `GET /api/health` | Detailed service status and live queue depths | `200` | — |
| `GET /api/metrics` | Prometheus scrape endpoint | `200` | — |

---

## Dead Letter Queue (DLQ) Inspection & Replay

Requires an authenticated JWT with `role: "admin"`.

1. Inspect queue depths:
   ```bash
   curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:3000/api/ops/queues
   ```
2. List recently failed reviews with `correlationId` and `errorReason`:
   ```bash
   curl -H "Authorization: Bearer $ADMIN_TOKEN" "http://localhost:3000/api/ops/reviews/failed?limit=25"
   ```
3. Once root cause is resolved (e.g., upstream LLM restored), replay up to `limit` messages (1–100) from `review_dlq` back into `review_queue`:
   ```bash
   curl -X POST http://localhost:3000/api/ops/dlq/replay \
     -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"limit": 20}'
   ```

---

## Scaling Guidelines

- **Horizontal API scaling**: Run multiple `server` replicas behind a load balancer (Nginx, ALB, or Kubernetes Ingress). Sticky sessions are not required if WebSocket transport is used directly; otherwise enable sticky sessions for Socket.IO long-polling fallback. Redis adapter automatically syncs room broadcasts across replicas.
- **Horizontal worker scaling**: Increase worker replicas or tune `WORKER_CONCURRENCY` within your Groq API rate limits.
  ```bash
  docker compose up -d --scale worker=4
  ```
- **Redis memory management**: Docker Compose configures `--maxmemory 256mb --maxmemory-policy allkeys-lru` with AOF persistence so cache pressure never crashes Redis.

---

## Troubleshooting

| Symptom | Check |
| :--- | :--- |
| `GET /api/health/ready` returns `503` | Inspect `checks` object (`database`, `rabbitmq`, `redis`) in response JSON |
| Jobs stay in `pending` | Confirm `worker` container is running and `review_queue` has active consumers via `/api/ops/queues` |
| Spike in `review_dlq` | Inspect `/api/ops/reviews/failed` for `errorReason` (timeout, JSON parse, circuit open, invalid API key) |
| Users see `429 Too Many Requests` | Check `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After` headers; verify user's `plan` |
| Duplicate submissions skipped | Check `X-Idempotency-Replayed: true` response header or `cacheHit: true` in body |
