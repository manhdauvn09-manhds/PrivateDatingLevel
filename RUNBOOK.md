# Runbook — Private LevelUp Dating (Production Ops)

> PHASE-18c artifact. Audience: on-call engineer. Goal: time-to-mitigation < 30 minutes.

## 1. Service map

```
[Browser]
  ↓ HTTPS (Cloudflare → Nginx :443)
[Nginx gateway]
  ↓
  ├── /            → web (Next.js, :3000)
  ├── /api/v1/auth/*    → auth-svc (Gin, :8001)
  ├── /api/v1/identity/* → identity-svc (Fiber, :8002, identity_zone DB)
  ├── /api/v1/profile/* → profile-svc (Fiber, :8003)
  ├── /api/v1/suggestions/*, /interactions/* → matching-svc (Fiber, :8004)
  ├── /api/v1/friend-*, /rooms, /messages, /sse/* → room-svc (Fiber, :8005)
  └── /api/v1/admin/*   → admin-svc (Fiber, :8006)
[MySQL 8 — identity_zone + dating_zone]
[Redis 7]
[MinIO]
```

## 2. Health & dashboards

| Check | URL / Command |
|-------|---------------|
| Gateway liveness | `curl https://app.privatelevelup.dating/healthz` |
| Web (Next.js) | `docker logs pld_web --tail 100` |
| Each microservice | `docker compose ps` (every service should be `Up (healthy)`) |
| DB | `docker exec pld_mysql mysqladmin -uadmin -p ping` |
| Redis | `docker exec pld_redis redis-cli ping` |
| MinIO | `mc admin info pld-prod` |

Metrics (when wired): Prometheus `/metrics` per service, Grafana board `pld-prod`.

## 3. Common incidents

### 3.1 "Web down — 502 from gateway"

```
docker compose ps web
docker compose logs web --tail 200
```

- Container restart loop → check `next.config.mjs` env: missing `ADMIN_SECRET_PATH` in prod just warns (not fatal); missing `BACKEND_BASE_URL` fatal for SSR.
- High memory → restart (`docker compose restart web`); investigate the page route in logs.

### 3.2 "Notifications not arriving / SSE silent"

1. Confirm SSE endpoint live: `curl -H 'Cookie: pld_session=...' -N https://app/api/v1/sse/notifications` — should send `:keepalive` every 25s.
2. Confirm Nginx not buffering: `nginx.conf` `location ~ ^/api/v1/sse(/|$)` has `proxy_buffering off;` and `X-Accel-Buffering: no`.
3. Frontend BroadcastChannel: open DevTools → Application → Service Workers — verify SW registered + active.

### 3.3 "Admin can't sign in / /admin redirects to /home"

- `pld_admin` cookie not set → `/api/auth/me` must return `is_admin: true` from BE; verify in DB: `SELECT is_admin FROM dating_zone.users WHERE user_id = '<id>';`.
- Cookie expired (30 days) → re-login.
- `ADMIN_SECRET_PATH` mismatch between deploy env and URL → check `process.env.ADMIN_SECRET_PATH` matches the URL the user typed.

### 3.4 "Refresh token rotation broken — sudden mass logout"

- Check `auth-svc` logs for `refresh_used` markers (PHASE-03 reuse detection).
- If a deploy invalidated the cookie key, all sessions died — communicate, monitor support.
- Restore prev `JWT_PRIVATE_KEY` from secret manager if rotation was unintentional.

### 3.5 "Database read errors / connection pool exhausted"

```
docker exec pld_mysql mysql -uadmin -p -e "SHOW PROCESSLIST" | head -50
```

- If many `Locked` rows → app is doing long transactions; check service that owns the slow query.
- Restart the misbehaving service (NOT the DB).

### 3.6 "Secret leaked in git history"

1. Rotate the secret immediately (DB password, OIDC client secret, JWT key, **ADMIN_SECRET_PATH**, MinIO root, etc.).
2. Run `git log --all -p -- <file>` to confirm scope.
3. Use BFG (`bfg --delete-files <file>`) or `git filter-repo --invert-paths --path <file>`.
4. Force-push (coordinated; all clones must re-clone) — only after rotation done.
5. Audit access logs for any usage of the leaked secret between leak time and rotation.

## 4. Deploy / rollback

### Deploy
- Tag `vX.Y.Z` → CI builds → manual approval → `docker-compose.prod.yml` pull + up -d.
- Smoke check: `/healthz` 200, login flow, send message, /admin (admin user).

### Rollback
- `git tag` previous version: `docker pull pld_web:vPREV` → swap image tag → `docker compose up -d --no-deps web`.
- DB migrations: **never rollback automatically**; rollback only forward-fix migrations.

## 5. Backup & DR

- MySQL: daily `mysqldump` of `identity_zone` (encrypted) + `dating_zone` to MinIO `pld-backups/db/YYYY-MM-DD/`. Retention 30 days.
- MinIO: replicate to secondary bucket region (TBD).
- Redis: ephemeral (no backup); accept cold-cache after restart.

Recovery objectives: **RTO 4h, RPO 24h** (acceptable for an internal dating app).

## 6. On-call

- Rotation: weekly, Mon 09:00 → Mon 09:00.
- Primary contact: PagerDuty escalation chain `pld-prod`.
- Severity:
  - **SEV-1** total outage / data leak → respond within 15 min.
  - **SEV-2** degraded core flow (login, chat) → within 1h.
  - **SEV-3** non-core impact → next business day.

## 7. Useful commands

```
# Tail all service logs
docker compose logs -f --tail 100

# Reset stuck queue
docker exec pld_redis redis-cli FLUSHDB  # CAREFUL — only when known safe

# Force JWT rotation (auth-svc)
docker exec pld_auth ./auth-svc --rotate-keys

# Quick smoke
curl -sf https://app.privatelevelup.dating/healthz
curl -sf https://app.privatelevelup.dating/api/auth/me
```

## 8. Incident postmortem template

Use [./postmortem-template.md](postmortem-template.md) (TBD). Required sections: timeline, root cause, contributing factors, action items with owners + dates.
