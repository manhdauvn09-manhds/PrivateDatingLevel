# Private LevelUp Dating App (PLD)

A modern, secure, and privacy-focused dating platform built with Go microservices and React/Next.js frontend.

## Quick Navigation

👉 **New to PLD?** Start here:
- [Complete Reference Guide](/docs/PLD-Complete-Reference.html) — Architecture, services, database schema, API endpoints
- [Quick Start: Adding a Service](/docs/QUICK-START-SERVICES.md) — Template for new Go microservices
- [Database Migrations Guide](/docs/DB-MIGRATIONS.md) — How to safely modify schema
- [Error Codes & Troubleshooting](/docs/ERROR-CODES.md) — API error reference and debugging

## Project Overview

**Private LevelUp** is a dating application built on a microservices architecture with strong emphasis on privacy and security:

- **6 Independent Microservices** (auth, profile, matching, room, chat, admin)
- **Two-Schema Database** (identity_zone for PII, dating_zone for anonymous data)
- **OAuth2/OIDC Authentication** with Google Sign-In
- **JWT RS256** asymmetric token signing with refresh rotation
- **Real-time Messaging** via WebSocket
- **AI-Powered Matching** with Redis caching
- **Frontend:** Next.js 14 with BFF pattern

**Status:** ✅ Production-ready (as of 2026-05)

## Repository Structure

```
PrivateDatingLevel/
├── src/
│   ├── backend/                 # Microservices
│   │   ├── auth-svc/            # OAuth2 + JWT provider
│   │   ├── profile-svc/         # User profile management
│   │   ├── matching-svc/        # AI-powered suggestions
│   │   ├── room-svc/            # Friend rooms
│   │   ├── chat-svc/            # WebSocket messaging
│   │   └── admin-svc/           # Admin operations
│   └── web/                     # Next.js frontend
│       ├── src/
│       │   ├── app/             # App router structure
│       │   ├── components/      # React components
│       │   ├── hooks/           # Custom React hooks
│       │   ├── stores/          # Zustand state
│       │   └── lib/             # Utilities
│       └── public/              # Static assets
├── docs/
│   ├── PLD-Complete-Reference.html    # 📖 Start here!
│   ├── QUICK-START-SERVICES.md        # New service template
│   ├── DB-MIGRATIONS.md               # Schema changes
│   └── ERROR-CODES.md                 # API errors & fixes
├── scripts/
│   ├── smoke-test.sh            # Health checks
│   ├── integration-test.sh       # End-to-end tests
│   ├── load-test.sh             # Performance baseline
│   ├── deployment-verify.sh      # Post-deploy verification
│   └── deploy-web.sh            # Automated web deployment
├── migrations/                  # Database migrations
├── docker-compose.yml           # All services
└── .env.example                 # Configuration template
```

## Getting Started

### Prerequisites

- Docker & Docker Compose
- PostgreSQL 15+
- Redis 7+
- Go 1.21+ (for backend development)
- Node.js 18+ (for frontend development)

### Local Development Setup

```bash
# 1. Clone repository
git clone https://github.com/privatedating/level-up.git
cd level-up

# 2. Configure environment
cp .env.example .env
# Edit .env with your Google OAuth credentials

# 3. Start all services
docker-compose up -d

# 4. Verify health
./scripts/smoke-test.sh

# 5. Access application
# Frontend: http://localhost:3000
# API Docs: http://localhost:3000/api/docs
```

### Running Tests

```bash
# Health checks (all services responding)
./scripts/smoke-test.sh

# Integration tests (auth → profile → matching flows)
./scripts/integration-test.sh

# Performance baseline (response times, throughput)
./scripts/load-test.sh

# Full post-deployment verification
./scripts/deployment-verify.sh
```

## Key Documentation

### 📖 Reference Guides

| Document | Purpose | Audience |
|----------|---------|----------|
| [Complete Reference](/docs/PLD-Complete-Reference.html) | Full architecture, services, schema, API endpoints | Everyone |
| [Quick Start Services](/docs/QUICK-START-SERVICES.md) | Template for adding new microservices | Backend developers |
| [DB Migrations](/docs/DB-MIGRATIONS.md) | Safe schema changes, rollback procedures | Database engineers |
| [Error Codes](/docs/ERROR-CODES.md) | API error reference and troubleshooting | Developers, DevOps |

### 🔗 External References

- [Google OAuth Documentation](https://developers.google.com/identity/openid-connect)
- [JWT Best Practices](https://tools.ietf.org/html/rfc7519)
- [PostgreSQL Docs](https://www.postgresql.org/docs/15/)
- [Redis Documentation](https://redis.io/docs/)
- [Gin Web Framework](https://github.com/gin-gonic/gin)
- [Next.js 14 Docs](https://nextjs.org/docs)

## Microservices

### auth-svc (Port 8001)
OAuth2 + JWT provider. Handles login, token refresh, session validation.

**Key Endpoints:**
- `POST /api/v1/auth/oidc/exchange` — Exchange OAuth code for JWT pair
- `POST /api/v1/auth/refresh` — Rotate access + refresh tokens
- `GET /api/v1/auth/me` — Current user info
- `GET /health` — Service health

### profile-svc (Port 8002)
User profile management. Profile wizard (5 steps), avatar upload, status.

**Key Endpoints:**
- `GET /api/v1/profile/me` — Current user profile
- `PUT /api/v1/profile/me` — Update profile
- `POST /api/v1/profile/me/avatar` — Upload avatar
- `GET /health` — Service health

### matching-svc (Port 8003)
AI-powered dating suggestions using collaborative filtering.

**Key Endpoints:**
- `GET /api/v1/suggestions` — Get matching suggestions (paginated)
- `POST /api/v1/suggestions/:user_id/skip` — Skip user (feedback)
- `GET /health` — Service health

### room-svc (Port 8004)
Friend room (1-on-1 chat room) management and lifecycle.

**Key Endpoints:**
- `POST /api/v1/friend-requests` — Send friend request
- `PUT /api/v1/friend-requests/:id/accept` — Accept request → create room
- `GET /api/v1/rooms` — List user's rooms
- `PUT /api/v1/rooms/:id/level` — Vote to increase level (1-5)
- `GET /health` — Service health

### chat-svc (Port 8005)
Real-time messaging via WebSocket, message history, notifications.

**Key Endpoints:**
- `GET /api/v1/rooms/:room_id/messages` — Message history (paginated)
- `WS /ws/chat/:room_id` — WebSocket real-time chat
- `POST /api/v1/rooms/:room_id/messages` — HTTP message send (fallback)
- `GET /health` — Service health

### admin-svc (Port 8006)
Admin dashboard, user management, reporting, analytics.

**Key Endpoints:**
- `GET /admin/users` — List all users
- `PATCH /admin/users/:user_id` — Modify user (admin only)
- `GET /admin/reports` — View reported content
- `GET /health` — Service health

### web (Port 3000)
Next.js frontend with BFF pattern. All requests proxied through Next.js middleware.

**Key Routes:**
- `/` — Landing page
- `/login` — Sign in with Google
- `/profile/setup/*` — Profile wizard
- `/home` — Main matching page
- `/rooms/:id` — Chat room
- `/account` — Account settings

## Authentication Flow

Complete OAuth2 + JWT flow:

```
1. User clicks "Login with Google"
   ↓
2. Frontend: GET /api/auth/start
   → Generates PKCE + state
   → Sets httpOnly cookies
   ↓
3. Redirect to Google Authorize
   ↓
4. User logs in + approves
   ↓
5. Google: Redirect /api/auth/callback?code=...
   ↓
6. Next.js BFF:
   - Validates PKCE
   - Exchanges code for JWT
   - Sets httpOnly cookies
   ↓
7. Frontend: useSession() hydrates auth store
   ↓
✓ Authenticated
```

**Token Lifecycle:**
- **Access Token:** 15 min (stateless, RS256 signed)
- **Refresh Token:** 7 days (rotated on use, Redis family chain)
- **Session Cookie:** httpOnly, CSRF-protected

## Database Schema

### Two-Schema Architecture

**identity_zone** (PII Vault - auth-svc only)
- `identity_records` — Email fingerprints (HMAC-SHA256)
- `verification_audit` — Immutable audit log

**dating_zone** (Fully Anonymous - all services)
- `users` — User profiles, status, settings
- `friend_requests` — 7-day auto-expiry
- `friend_rooms` — 1-on-1 chat rooms (level 1-5)
- `messages` — Chat history (TTL: 90 days)
- `match_scores` — Redis-backed (24h TTL)
- `blocks` — User blocking list
- `reports` — Content/user reporting

**Key Constraints:**
- All user references use UUID (no plaintext IDs)
- Email fingerprints indexed for identity lookup
- Presigned URLs for avatars (no direct S3 access)
- Message TTL auto-deletes old messages

## Deployment

### VPS Deployment

```bash
# SSH into VPS
ssh user@dating.level-up.dev

# Navigate to app
cd /opt/apps/pld

# Pull latest code
git pull origin main

# Deploy with verification
./scripts/deployment-verify.sh

# Check logs
docker logs -f pld-web
```

### Pre-Deployment Checklist

- [ ] Environment variables up to date
- [ ] Database migrations run
- [ ] Redis cache cleared
- [ ] MinIO bucket configured
- [ ] Google OAuth credentials valid
- [ ] SSL certificates not expired
- [ ] Nginx config syntax valid
- [ ] Health checks passing
- [ ] Logs reviewed for errors

### Rollback Procedure

```bash
# Stop current version
docker-compose down

# Revert to previous tag
git checkout <previous-tag>

# Rebuild and restart
docker-compose up -d --build

# Verify health
./scripts/smoke-test.sh
```

## Monitoring & Observability

### Health Checks

All services expose `/health` endpoint (no auth):

```bash
curl http://localhost:8001/health
# Returns: {"status":"ok","service":"auth-svc","time":"2026-05-18T..."}
```

Automated monitoring:
```bash
# Run smoke tests every 5 minutes
*/5 * * * * /opt/apps/pld/scripts/smoke-test.sh >> /var/log/pld-health.log
```

### Logging

Services output structured JSON logs for easy aggregation:

```bash
docker logs pld-auth-svc --tail 100
# Filter errors: | jq 'select(.level=="error")'
# Filter user: | jq 'select(.user_id=="uuid")'
```

### Performance Baselines

Establish baseline after deployment:

```bash
./scripts/load-test.sh 50 1000
# Saves baseline to: /tmp/pld-baseline-YYYYMMDD.txt
# Compare on next deployment: <20% variance is acceptable
```

## Common Tasks

### Add a New Microservice

See: [QUICK-START-SERVICES.md](/docs/QUICK-START-SERVICES.md)

```bash
# Use template from docs to create new service
# Add to docker-compose.yml
# Run: docker-compose up -d new-svc
# Test: curl http://localhost:PORT/health
```

### Modify Database Schema

See: [DB-MIGRATIONS.md](/docs/DB-MIGRATIONS.md)

```bash
# Create migration file
# migrations/NNN_description.sql

# Test locally
psql -U postgres -d dating_zone -f migrations/NNN_description.sql

# Deploy
docker exec pld-postgres psql -U postgres -d dating_zone -f /migrations/NNN_description.sql
```

### Troubleshoot API Error

See: [ERROR-CODES.md](/docs/ERROR-CODES.md)

```bash
# Find error code in ERROR-CODES.md
# Follow troubleshooting steps
# Check service logs: docker logs pld-<service>
# Query database if needed
```

### Update Frontend

```bash
cd src/web

# Make changes
# Test locally: npm run dev

# Deploy
cd /opt/apps/pld
./scripts/deploy-web.sh
```

## Security Practices

### Privacy-First Design
- ✅ Email never stored (HMAC fingerprint only)
- ✅ All user data in anonymous schema (dating_zone)
- ✅ PII isolated (identity_zone, auth-svc only)
- ✅ Presigned URLs for file access (no direct S3)

### Authentication
- ✅ OAuth2/OIDC with Google (no passwords stored)
- ✅ RS256 asymmetric tokens (public key verification)
- ✅ Refresh token rotation (prevents reuse attacks)
- ✅ httpOnly cookies (XSS protection)

### API Security
- ✅ CORS origin allowlist
- ✅ Rate limiting on sensitive endpoints
- ✅ Idempotency keys for mutations
- ✅ WebSocket origin validation
- ✅ JWT exp claim validation

### Infrastructure
- ✅ TLS/HTTPS everywhere
- ✅ Environment variables for secrets (not hardcoded)
- ✅ Health checks + auto-restart
- ✅ Immutable audit logs

## Development Workflow

### Local Development

```bash
# Terminal 1: Start all services
docker-compose up

# Terminal 2: Frontend development
cd src/web
npm install
npm run dev
# Open http://localhost:3000

# Terminal 3: Watch backend logs
docker logs -f pld-auth-svc
```

### Testing

```bash
# Unit tests (backend)
cd src/backend/auth-svc
go test ./...

# Frontend tests
cd src/web
npm test

# Integration tests
./scripts/integration-test.sh

# Load tests
./scripts/load-test.sh 100 5000
```

### Code Review Checklist

- [ ] Changes documented in comments
- [ ] No hardcoded secrets/credentials
- [ ] Tests written and passing
- [ ] Backward-compatible (can deploy to running system)
- [ ] Database migrations included (if schema change)
- [ ] Health endpoints still working
- [ ] No performance regressions

## Troubleshooting

### Service won't start
```bash
docker logs pld-<service> | tail -50
# Check: environment variables, database connection, port conflicts
```

### Database issues
```bash
docker exec pld-postgres psql -U postgres -d dating_zone
# Check: tables exist, migrations ran, disk space
```

### WebSocket not connecting
```bash
# Check: origin matches allowlist, JWT valid, service healthy
curl -I http://localhost:8005/health
```

### Authentication fails
```bash
# Check: Google OAuth credentials, JWT public key, session cookie
curl -b "pld_session=..." http://localhost:3000/api/auth/me
```

For detailed troubleshooting: See [ERROR-CODES.md](/docs/ERROR-CODES.md)

## Contributing

1. **Discuss** — Open an issue for features or major changes
2. **Branch** — Create feature branch from `main`
3. **Code** — Follow existing patterns (see QUICK-START)
4. **Test** — Run local tests + integration tests
5. **Document** — Update docs if schema/API changes
6. **Review** — Create PR with description
7. **Deploy** — Merge → automatically deployed via CI/CD

## License

Private — Internal use only

## Support

- **Documentation:** [PLD Complete Reference](/docs/PLD-Complete-Reference.html)
- **Issues:** Create GitHub issue
- **Security:** Contact security@level-up.dev (do not create public issue)
- **Performance:** See [load-test.sh](/scripts/load-test.sh) baseline

## Quick Links

- 📖 [Complete Architecture Guide](/docs/PLD-Complete-Reference.html)
- 🚀 [Service Template](/docs/QUICK-START-SERVICES.md)
- 📦 [Database Migrations](/docs/DB-MIGRATIONS.md)
- 🐛 [Error Codes & Debugging](/docs/ERROR-CODES.md)
- ✅ [Smoke Tests](/scripts/smoke-test.sh)
- 🧪 [Integration Tests](/scripts/integration-test.sh)
- 📊 [Load Tests](/scripts/load-test.sh)

---

**Last Updated:** 2026-05-18 | Status: ✅ Production
