# CodeSense AI

CodeSense AI is a distributed code review, automated refactoring, and collaborative review platform built with Node.js, Express 5, MongoDB, Redis, RabbitMQ, Socket.IO, React 19, and Monaco Editor.

## Features

- **Async Code Review Pipeline**: Reviews JavaScript, TypeScript, Python, Java, C++, Go, Rust, PHP, and Git diffs through a durable RabbitMQ work queue with exponential backoff retries and a Dead Letter Queue (DLQ).
- **Content-Addressed Caching (Redis)**: Identical code submissions hit a SHA-256 Redis cache for instant results while reducing LLM API cost and latency.
- **Auto-Refactor & Diff Viewer**: Generates refactored code protected by a circuit breaker and renders a side-by-side Monaco diff view.
- **Distributed Rate Limiting & Idempotency**: Sliding-window Redis rate limiters (tiered by `free`, `pro`, `team`) plus `Idempotency-Key` support on mutating endpoints.
- **Scalable Real-Time Collaboration**: Collaborative rooms (`/room/:roomId`) backed by the Socket.IO Redis adapter, Redis presence/state persistence, and internal Pub/Sub review outcome delivery.
- **GitHub PR Review & Webhooks**: Analyze pull requests by URL and verify incoming GitHub webhooks with HMAC-SHA256 (`x-hub-signature-256`).
- **Organizations & Billing**: Team workspaces with email invites, single-aggregation team stats, and Razorpay subscriptions with constant-time signature verification.
- **Observability & Operations**: Structured JSON logging with secret redaction, request correlation IDs, Prometheus metrics (`/api/metrics`), Kubernetes liveness/readiness probes, graceful shutdown, and admin DLQ replay endpoints.

## Architecture

```mermaid
flowchart LR
    Client["React + Monaco SPA"] --> API["Express API + Socket.IO"]
    API --> Redis[("Redis 7")]
    API --> Mongo[("MongoDB 7")]
    API --> RMQ["RabbitMQ\n(Main / Retry / DLQ)"]
    RMQ --> Worker["Review Worker Pool"]
    Worker --> Groq["Groq LLM API"]
    Worker --> Redis
    Worker --> Mongo
    Prom["Prometheus"] --> API
```

For full design details, see:
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, Redis keyspace, RabbitMQ topology, circuit breaker, security model.
- [docs/OPERATIONS.md](docs/OPERATIONS.md) — Runbook, environment variables, Docker Compose stack, probes, DLQ replay, scaling.
- [docs/API.md](docs/API.md) — REST endpoints, standard headers, and Socket.IO event contracts.
- [PROJECT_CODEBASE_EXPLANATION.md](PROJECT_CODEBASE_EXPLANATION.md) — Module-by-module codebase reference.

## Quick Start

### Docker Compose (Full Stack)

```bash
cp server/.env.example server/.env
# Configure GROQ_API_KEY, JWT secrets, and INTERNAL_EVENT_SECRET
docker compose up --build -d
```

Services:
- API Server: `http://localhost:3000`
- RabbitMQ Management: `http://localhost:15672`
- Prometheus: `http://localhost:9090`

### Local Development

```bash
cd server && npm install
cd ../client && npm install

# Terminal 1: API Server
cd server && npm run dev

# Terminal 2: Review Worker
cd server && node worker.js

# Terminal 3: Frontend
cd client && npm run dev
```

## Testing & Verification

```bash
# Backend Vitest suite
cd server && npm test

# Frontend lint & production build
cd client && npm run lint && npm run build
```

## License

MIT
