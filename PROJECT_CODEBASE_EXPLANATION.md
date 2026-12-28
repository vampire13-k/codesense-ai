# CodeSense AI — Complete Line-by-Line & Architectural Codebase Guide

This document provides an exhaustive, module-by-module technical explanation of the **CodeSense AI** codebase. It explains how every component, model, controller, service, socket handler, message queue worker, and user interface operates step by step.

---

## 📁 1. Directory Structure & System Layout

```text
codesense-ai/
├── Dockerfile                      # Multi-stage Docker build for API Server
├── Dockerfile.worker               # Docker build for RabbitMQ worker process
├── docker-compose.yml              # Complete container orchestration setup
├── README.md                       # High-level overview & setup instructions
├── PROJECT_CODEBASE_EXPLANATION.md # Comprehensive architectural breakdown (This document)
│
├── server/                         # Backend Express + Socket.io + Worker Application
│   ├── server.js                   # Server entry point: HTTP, DB, Socket.io initialization
│   ├── worker.js                   # RabbitMQ queue consumer & LLM reviewer service
│   ├── package.json                # Dependencies, scripts (Vitest, Nodemon)
│   ├── tests/                      # Vitest unit & integration test suites
│   │   ├── auth.test.js
│   │   ├── github.test.js
│   │   └── health.test.js
│   └── src/
│       ├── app.js                  # Express middleware, CORS, route registrations
│       ├── config/
│       │   ├── db.js               # Mongoose MongoDB connection handler
│       │   ├── rabbitmq.js         # RabbitMQ connection & channel assertion
│       │   └── socket.js           # Socket.io gateway & real-time room events
│       ├── controllers/
│       │   ├── auth.controller.js  # Registration, login, refresh tokens, GitHub OAuth
│       │   ├── review.controller.js# Review submission, detail retrieval, AI refactor
│       │   ├── organization.controller.js # Team creation, member invites, org stats
│       │   ├── github.controller.js# GitHub PR URL diff analyzer & webhooks
│       │   ├── billing.controller.js# Razorpay orders, payment verify, webhooks
│       │   └── health.controller.js # System status health monitor
│       ├── middleware/
│       │   ├── auth.middleware.js # JWT Access Token verification
│       │   └── error.middleware.js# Global HTTP error responder
│       ├── models/
│       │   ├── user.model.js       # User database schema
│       │   ├── review.model.js     # Code review database schema
│       │   └── organization.model.js# Organization database schema
│       ├── routes/
│       │   ├── auth.route.js
│       │   ├── review.route.js
│       │   ├── organization.route.js
│       │   ├── github.route.js
│       │   ├── billing.route.js
│       │   └── health.route.js
│       ├── services/
│       │   ├── auth.service.js
│       │   └── review.service.js   # DB review creation & RabbitMQ queue publishing
│       └── utils/
│           ├── generateTokens.js   # JWT sign access & refresh token utilities
│           └── sendMail.js         # Nodemailer email dispatch
│
└── client/                         # Frontend React + Vite + Monaco + Redux Application
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx                 # React Router view definitions & route protection
        ├── main.jsx                # React root mount & Redux Provider setup
        ├── components/
        │   ├── Navbar.jsx          # Glassmorphism navigation bar
        │   ├── DiffViewer.jsx      # Monaco side-by-side code diff comparison
        │   ├── AuthProvider.jsx    # Authentication state bootstrap
        │   ├── ProtectedRoute.jsx  # Authenticated route guard
        │   └── PublicRoute.jsx     # Unauthenticated route guard
        ├── pages/
        │   ├── Dashboard.jsx       # Main code editor & review analysis view
        │   ├── ReviewDetails.jsx   # Detailed review view with Auto-Fix refactor
        │   ├── Organization.jsx    # Team workspace management & developer stats
        │   ├── Room.jsx            # Real-time multiplayer collaborative room
        │   ├── Stats.jsx           # User growth trends & review analytics
        │   ├── Billing.jsx         # Subscription tiers & Razorpay payment modal
        │   ├── Login.jsx           # User sign in form
        │   └── Register.jsx        # User registration form
        ├── hooks/
        │   └── useSocket.js        # Socket.io connection hook
        ├── services/
        │   └── api.js              # Axios instance with auto refresh token interceptor
        └── store/
            ├── store.js            # Redux Toolkit store config
            └── authSlice.js        # Auth state reducer & thunks
```

---

## ⚡ 2. Core Server & Execution Lifecycle

### `server/server.js`
- **Purpose**: Server bootstrap entrypoint.
- **How it works**:
  1. Loads environment variables via `dotenv.config()`.
  2. Calls `connectDB()` to connect to MongoDB using Mongoose.
  3. Calls `connectRabbitMQ()` to establish AMQP connection and declare the durable `review_queue`.
  4. Wraps Express `app` inside Node's native `http.createServer(app)`.
  5. Initializes Socket.io via `initSocket(httpServer)`.
  6. Starts listening on `process.env.PORT` (default `3000`).

### `server/src/app.js`
- **Purpose**: Configures Express application middleware and routing hierarchy.
- **How it works**:
  1. Configures CORS with credentials support for `CLIENT_URL`.
  2. Mounts `/api/billing/webhook` with `express.raw({ type: "application/json" })` before standard `express.json()` parser so Razorpay signature verification receives exact raw body bytes.
  3. Mounts standard middleware: `express.json()`.
  4. Mounts modular API routers:
     - `/api/auth` -> `authRouter`
     - `/api/review` -> `Reviewrouter`
     - `/api/org` -> `organizationRouter`
     - `/api/billing` -> `billingRouter`
     - `/api/github` -> `githubRouter`
     - `/api/health` -> `healthRouter`
  5. Registers `errorMiddleware` as final error handling layer.

---

## 🗄️ 3. Database Models Explained

### `server/src/models/user.model.js`
- `name` (String, required): User's display name.
- `email` (String, unique): User's email address.
- `password` (String): Bcrypt hashed password (optional for OAuth users).
- `githubId` (String): External GitHub user ID for OAuth.
- `avatar` (String): Profile picture URL.
- `plan` (Enum: `free`, `pro`, `team`): Current subscription tier.
- `growthScore` (Number): Aggregated developer quality rating.
- `refreshToken` (String): Stored active refresh token for auth rotation.

### `server/src/models/review.model.js`
- `userId` (ObjectId, ref: User): Owner who requested review.
- `type` (Enum: `pr`, `manual`): Review request source.
- `status` (Enum: `pending`, `processing`, `completed`, `failed`): Queue pipeline state.
- `code` (String): Code content analyzed.
- `language` (String): Programming language identifier.
- `score` (Number 0–100): Calculated code quality rating.
- `issues` (Array):
  - `line` (Number): Affected line number.
  - `severity` (Enum: `critical`, `warning`, `suggestion`).
  - `category` (String): Issue classification (Security, Performance, Bug, Style).
  - `message` (String): Brief summary.
  - `explanation` (String): Why it's a problem.
  - `suggestion` (String): Recommended fix code.
- `refactoredCode` (String): AI-generated complete clean source code.
- `errorReason` (String): Failure log if worker fails.

### `server/src/models/organization.model.js`
- `name` & `slug` (String, unique): Team workspace identifier.
- `ownerId` (ObjectId, ref: User): Organization owner.
- `members` (Array of ObjectIds & roles): List of developers and permissions (`owner`, `admin`, `member`).
- `invites` (Array): Outstanding email invitation tokens with 24h expiration dates.

---

## 4. RabbitMQ Queue & Worker Architecture (`server/src/config/rabbitmq.js`, `server/worker.js`)

For the complete exchange/queue topology diagram and retry schedule, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Topology
- `codesense.review.exchange` -> `review_queue` (`review.submit`) — primary durable work queue.
- `codesense.retry.exchange` -> `review_retry_queue` (`review.retry`) — delay queue using per-message TTL exponential backoff (`2s`, `4s`, ...) that dead-letters back to `codesense.review.exchange`.
- `codesense.dlx` -> `review_dlq` (`review.dead`) — Dead Letter Queue for exhausted retries and malformed poison messages.

### `server/worker.js` Deep Dive
1. **Concurrency**: Configures `channel.prefetch(WORKER_CONCURRENCY)` (default `2`) and tracks in-flight jobs for graceful drain on `SIGTERM`/`SIGINT`.
2. **Execution Steps**:
   - Consumes `{ reviewId, correlationId, attempt }` from `review_queue` and sets DB status to `"processing"`.
   - Wraps Groq LLM call inside a timeout guard (`LLM_TIMEOUT_MS`) and a three-state `CircuitBreaker` (`CLOSED` -> `OPEN` -> `HALF_OPEN`).
   - Parses LLM output via `parseJSONResponse` (strips markdown fences and extracts JSON object).
   - Writes `score`, `issues`, `status: "completed"`, `processingTimeMs`, and `retryCount` to MongoDB.
   - Populates the Redis content-addressed cache (`review:cache:<sha256>`) and invalidates user stats/history caches.
   - Acknowledges the message with `channel.ack(message)`.
   - Publishes outcome to Redis Pub/Sub channel `codesense:events:review` (with authenticated HTTP fallback `/api/ops/internal/review-event`).
3. **Retry & DLQ Escalation**: Failed jobs under `MAX_RETRY_ATTEMPTS` are published to `review_retry_queue` with exponential backoff TTL. Exhausted or unparseable jobs go to `review_dlq`, mark the review `"failed"`, and emit a failure notification to the client.

---

## 5. Real-Time WebSockets (`server/src/config/socket.js`)

- **Redis Adapter**: Attaches `@socket.io/redis-adapter` for horizontal scaling across multiple API replicas.
- **Handshake Auth**: Verifies optional JWT bearer token on Socket.IO handshake and checks the Redis revocation list.
- **Internal Event Bridge**: Subscribes to `codesense:events:review` on Redis Pub/Sub so clients can no longer spoof `review:completed`.
- **Collaborative Review Rooms**:
  - `room:join`: Persists presence in Redis (`room:<roomId>:users`) and syncs latest editor snapshot from `room:<roomId>:state`.
  - `room:code-change`: Saves snapshot to Redis and broadcasts updates to peers.
  - `room:cursor-move`: Broadcasts cursor line and selection locations.
  - `room:chat-message`: Broadcasts trimmed chat messages (max 2000 chars).
  - `room:trigger-review`: Signals room peers that analysis has started.

---

## ⚡ 6. Detailed Controller Breakdown

### `review.controller.js`
- `reviewcontroller`: Validates code input, calls `submitReview` service to insert DB document and push job to RabbitMQ queue.
- `getReviewById`: Fetches review by ID, enforcing user access security checks.
- `refactorCode`: Accepts code snippet and issues array, invokes Groq LLaMA-3.3-70B model to generate clean refactored source code, returning refactored output to client for Monaco Diff Editor display.

### `organization.controller.js`
- `createOrganization`: Creates new org with unique URL slug and assigns requester as owner.
- `getUserOrgs`: Lists all organizations the requesting user belongs to.
- `invite`: Generates 32-byte secure crypto token, saves invite with 24-hour expiry, and sends invitation email via Nodemailer.
- `joinOrg`: Validates token, verifies invite email matches logged in user, appends member to org, and clears invite token.
- `getOrgStats`: Performs MongoDB aggregation pipeline over all organization members to calculate team average code scores and review counts.

### `github.controller.js`
- `analyzePRUrl`: Extracts owner, repo, and PR number from GitHub PR URL. Calls GitHub REST API with `Accept: application/vnd.github.v3.diff` header to fetch raw git diff, enqueues diff as code review.
- `handleWebhook`: Intercepts GitHub PR webhook events (`opened`, `synchronize`).

### `billing.controller.js`
- `createOrder`: Initializes Razorpay SDK and generates payment order ID for Pro/Team plans.
- `verifyPayment`: Verifies HMAC SHA256 signature using `RAZORPAY_KEY_SECRET` and upgrades user's plan.
- `handleWebhook`: Validates Razorpay webhook signature and upgrades user plan on `payment.captured` event.

---

## 🎨 7. Frontend Architecture & Flow

### `client/src/services/api.js` (Interceptor Logic)
- Attaches JWT `Authorization: Bearer <accessToken>` to every outgoing request.
- Implements **Silent Refresh Queue Interceptor**: If an HTTP request returns `401 Unauthorized`, interceptor pauses pending requests, calls `/api/auth/refresh` using saved refresh token, updates Redux store credentials, and replays queued failed requests seamlessly without user interruption.

### Key Page Components:
- **`Dashboard.jsx`**: Main code review interface featuring Monaco Editor, language picker, code review trigger, "⚡ Auto-Fix & Refactor" diff trigger button, and GitHub PR modal.
- **`DiffViewer.jsx`**: Modal component utilizing Monaco `@monaco-editor/react` `DiffEditor` to render side-by-side split code comparison (Original vs. Refactored).
- **`ReviewDetails.jsx`**: Historical review detail inspector (`/review/:reviewId`) rendering code score ring, issues list, and auto-refactor generator.
- **`Organization.jsx`**: Team portal for creating orgs, sending email invites, and analyzing team quality scores.
- **`Room.jsx`**: Multiplayer collaborative room (`/room/:roomId`) with synchronized Monaco Editor, active connected user badges, team chat drawer, and GitHub PR analyzer tab.

---

## 8. Edge Case, Security & Reliability Protections

1. **Circuit Breaker & Timeout Guards**: Worker and refactor calls wrap Groq API requests with `CircuitBreaker` (`CLOSED`/`OPEN`/`HALF_OPEN`) and strict timeouts.
2. **Content-Addressed Caching & Cache Invalidation**: Identical submissions return instantly from Redis (`cacheHit: true`); user stats/history and org stats caches are invalidated on updates.
3. **Sliding-Window Rate Limiting**: Redis sorted-set rate limiters enforce IP limits on auth endpoints and plan-tiered quotas (`free`/`pro`/`team`) on review/PR endpoints, with in-memory fallback.
4. **Idempotent Mutations**: `Idempotency-Key` header prevents duplicate review jobs and Razorpay orders during retries (`X-Idempotency-Replayed: true`).
5. **JWT Revocation & Webhook Signatures**: Logout revokes access tokens via Redis (`jti`/SHA-256 hash); Razorpay and GitHub webhooks verify HMAC-SHA256 using `crypto.timingSafeEqual` on raw request bytes.
6. **Structured Logging & Prometheus Metrics**: JSON logs with automatic secret redaction, `X-Request-Id` correlation, `/api/health/live`, `/api/health/ready`, and `/api/metrics`.
7. **Graceful Shutdown & Reconnects**: `SIGTERM`/`SIGINT` drain HTTP, Socket.IO, in-flight worker jobs, RabbitMQ, Redis, and MongoDB cleanly.
8. **Race Conditions in Refresh Token Requests**: Prevented using `isRefreshing` flag and queued request replay in `client/src/services/api.js`.
9. **Environment-Driven URLs**: `VITE_API_URL` and `VITE_SOCKET_URL` are used consistently across `api.js`, `authSlice.js`, `useSocket.js`, and `Room.jsx`.
10. **Linux Case-Sensitivity Fix**: Fixed `../utils/generatetokens.js` -> `../utils/generateTokens.js` import in `auth.controller.js` and added `MONGODB_URI` / `MONGO_URI` fallback in `db.js`.

For operational runbooks, see [docs/OPERATIONS.md](docs/OPERATIONS.md). For API contracts, see [docs/API.md](docs/API.md).
