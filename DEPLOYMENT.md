# Deployment Guide — Private LevelUp Dating

> PHASE-18c artifact. Step-by-step from clean infra to `v2.0.0` live.

## 1. Prerequisites

| Component | Version |
|-----------|---------|
| Docker | 24.0+ |
| Docker Compose | v2.20+ |
| Node | 20.19 (matches CI) |
| pnpm | 9.15 |
| Go | 1.22+ (for backend services) |
| MySQL | 8.0+ |
| Redis | 7.x |
| MinIO | RELEASE.2024+ |
| Nginx | 1.25+ (TLS 1.3 support) |

## 2. Environment variables (production)

Set in `.env.local` per service. Never commit.

### Web (Next.js)
```
NODE_ENV=production
APP_ENV=production
NEXT_PUBLIC_APP_NAME=PrivateLevelUp
BACKEND_BASE_URL=https://api.privatelevelup.dating
WS_BASE_URL=wss://api.privatelevelup.dating
OIDC_CLIENT_ID=<set>
OIDC_CLIENT_SECRET=<set>
OIDC_ISSUER_URL=<set>
OIDC_REDIRECT_URIS=https://app.privatelevelup.dating/api/auth/callback
COOKIE_SECURE=true

# Backend ready flags — flip when each service is finalised
BACKEND_PARTNERSHIP_READY=1
BACKEND_SETTINGS_READY=1
BACKEND_NOTIFICATIONS_READY=1
BACKEND_ADMIN_READY=1

# Admin obscured path — rotate periodically
ADMIN_SECRET_PATH=<random ≥32 char ASCII>
```

### Backend services
See per-service `.env.example`. Critical:
- `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` (RS256, rotate quarterly)
- `MYSQL_*` passwords for identity_zone + dating_zone (separate users with **identity_zone NEVER granted to admin role**)
- `REDIS_PASSWORD`
- `MINIO_ROOT_*`
- `OIDC_REDIRECT_URIS` allowlist

## 3. First-time deploy

```bash
# 1. Clone + check out tag
git clone <repo>
cd PrivateDatingLevel
git checkout v2.0.0

# 2. Database
docker compose up -d mysql redis minio
# Wait for healthy
docker compose ps
# Apply schema (idempotent)
docker exec -i pld_mysql mysql -uroot -p < src/database/init/01_schema.sql

# 3. Build images
docker compose -f src/docker-compose.yml build

# 4. Start backend services first
docker compose up -d auth-svc identity-svc profile-svc matching-svc room-svc admin-svc
# Smoke
docker compose logs auth-svc --tail 50

# 5. Start web + nginx
docker compose up -d web nginx

# 6. Smoke
curl https://app.privatelevelup.dating/healthz
```

## 4. Pre-prod checklist (PHASE-18 exit criteria)

- [ ] All `ImproveSecurityDocument.md` entries `done` / `mitigated` / `accepted`.
- [ ] `pnpm audit --prod --audit-level=high` zero findings (web).
- [ ] Go `govulncheck ./...` zero findings (each Go service).
- [ ] `gitleaks` clean on `main` head + last 100 commits.
- [ ] Lighthouse mobile: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 90.
- [ ] CSP enforced (not report-only); no console violations in DevTools.
- [ ] Service Worker registered + offline shell loads at `/offline`.
- [ ] `ADMIN_SECRET_PATH` rotated from any historical value.
- [ ] Backup script tested (mysqldump → MinIO).
- [ ] Runbook reviewed by on-call rotation.

## 5. Post-deploy verification

```bash
# Lighthouse (one-off)
pnpm dlx @lhci/cli autorun \
  --collect.url=https://app.privatelevelup.dating \
  --collect.numberOfRuns=3

# k6 SSE smoke
k6 run scripts/k6/sse-smoke.js \
  -e BASE=https://app.privatelevelup.dating \
  -e USERS=50

# Manual flows
# 1. SSO login → /home renders
# 2. Send message → partner receives via WS
# 3. SSE notifications → realtime badge updates
# 4. Admin (with is_admin user) → /admin loads, reports list renders
# 5. Logout → cookies cleared, redirect /sign-in
```

## 6. Rollback

```bash
# Identify last good tag
git tag --sort=-creatordate | head -5

# Pull previous image
docker pull <registry>/pld-web:v1.9.0

# Swap
docker compose -f src/docker-compose.yml up -d --no-deps web

# Verify
curl -sI https://app.privatelevelup.dating | head -1   # should be 200
```

**DB migrations**: NEVER rollback automatically — apply a forward-fix migration instead.

## 7. Monitoring / alerting (TBD)

| Signal | Threshold | Alert |
|--------|-----------|-------|
| 5xx rate | > 1% / 5 min | SEV-2 |
| SSE socket count | sudden drop > 50% | SEV-2 |
| DB connections | > 80% pool | SEV-2 |
| Disk free | < 10% | SEV-2 |
| Refresh-token reuse detection fires | any | SEV-1 |

Wire to PagerDuty `pld-prod`.

## 8. v2.0.0 tag

```bash
# After exit criteria pass + sign-off
git tag -a v2.0.0 -m "Web v2.0.0 — full PHASE-01..18 release"
git push origin v2.0.0
# Trigger production build via CI/CD with this tag
```
