# Security Policy — Private LevelUp Dating

> PHASE-18b artifact. Pairs with [ImproveSecurityDocument.md](ImproveSecurityDocument.md) (per-phase log) and the live [.gitleaks.toml](.gitleaks.toml).

## Reporting a vulnerability

- **Do not open a public GitHub issue** for security bugs.
- Email: `security@privatelevelup.dating` (rotate the alias if it changes).
- Expect acknowledgement within 2 business days.

## Threat model

| Asset | Sensitivity | Where stored |
|-------|-------------|--------------|
| Real identity ↔ pseudo_id mapping | **Critical** | `identity_zone` (vault DB, separate creds, **no read for ops/admin role**) |
| User messages | High | `dating_zone.messages` |
| Avatars | Medium | MinIO bucket (signed URLs, short TTL) |
| Voice notes / call audio | High | MinIO (encrypted at rest TBD) + ephemeral SFU |
| Admin moderation actions | High | `audit_logs` (append-only — no UPDATE/DELETE grant) |
| `is_admin` flag | High | `dating_zone.users.is_admin` (v1.1 schema) |

## OWASP Top 10 coverage (web frontend, BFF layer)

| ID | Threat | Mitigation |
|----|--------|------------|
| A01 | Broken Access Control | All BFF routes verify `pld_session` cookie + admin routes verify `pld_admin === "1"` cookie. BE re-checks JWT + `is_admin` on every `/api/v1/admin/*` (defense-in-depth). |
| A02 | Cryptographic Failures | JWT RS256 with key rotation (PHASE-03). Cookies `Secure`, `HttpOnly`, `SameSite=Lax`. Refresh token `Path=/api/auth` only. |
| A03 | Injection | All BFF route bodies validated via zod with type-safe schemas. Server-side PII regex (phone/email) as defense-in-depth — backend is canonical PII gate. |
| A04 | Insecure Design | Irreversible destructive actions (block, delete, commit) require 2- or 3-step confirmation with exact phrase. Zero-knowledge admin views — never email/phone/real-name. |
| A05 | Security Misconfiguration | CSP enforced via `next.config.mjs` headers. `BACKEND_*_READY` env flags fail-closed for production (mock disabled unless explicitly enabled). |
| A06 | Vulnerable Components | `pnpm audit` runs in CI (`web-ci.yml` `audit` job, blocks on `--audit-level=high`). Renovate / monthly review TBD. |
| A07 | Identification & Auth Failures | OIDC PKCE; refresh-token rotation with **reuse detection** — leaked token invalidates entire family (RFC 6819 §5.1.5). State cookie chống CSRF in OIDC flow. |
| A08 | Software & Data Integrity | Husky pre-commit (`pnpm test`); CI lockfile-pinned; gitleaks secret scan. |
| A09 | Logging & Monitoring | `audit_logs` append-only at DB level. Frontend `ErrorBoundary` does NOT render error messages (avoids PII leak). |
| A10 | SSRF | BFF `callBackend()` uses fixed env URL, never user-supplied. |

## Content Security Policy (PHASE-18b)

Current state (production):
- `script-src 'self' 'unsafe-inline'` — `unsafe-inline` retained because Next.js 14 still inlines hydration runtime. Tracked: migrate to nonce-based via `experimental.cspNonce`.
- `style-src 'self' 'unsafe-inline'` — Tailwind/shadcn inject inline style attributes; nonce-based requires significant refactor.
- `connect-src 'self' <BACKEND_BASE_URL> <WS_BASE_URL>` — XHR/SSE/WS cannot reach attacker-controlled origins.
- `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.

Production deploy MUST set `BACKEND_BASE_URL` and `WS_BASE_URL` so the build-time CSP is correct.

## Admin obscured path

- Rotation: change `ADMIN_SECRET_PATH` env var → rebuild + redeploy FE.
- Current value: read from `.env.local` only — never committed.
- If the path leaks (e.g. through prior git history), **assume compromise** and rotate immediately. `git filter-branch` / BFG repo-cleaner can purge old paths from history if needed.

## Secrets hygiene

- Pre-commit secret scan: `.gitleaks.toml` extends defaults with project-specific patterns (`COOKIE_SECRET`, `JWT_PRIVATE_KEY`, `OIDC_CLIENT_SECRET`, `MYSQL_ROOT_PASSWORD`, `REDIS_PASSWORD`, `MINIO_ROOT_PASSWORD`).
- CI gate: `web-ci.yml` `secret-scan` job runs `gitleaks/gitleaks-action@v2` on every push.
- `.env.local`, `secrets/`, `*.pem`, `*.key` ignored in `.gitignore`.
- Admin secret path (`src/web/ADMIN_SECRET_PATH.txt`) ignored.
- `.claude/settings.local.json` ignored.

## Incident response

See [RUNBOOK.md](RUNBOOK.md) §Incident.

## PHASE-19-sec4 hardening notes

### Cloudflare WAF rules (apply in CF dashboard)

- **Page Rule** `app.privatelevelup.dating/api/v1/auth/*` — WAF: bot fight mode "Super Bot Fight" + Rate limiting 5 req/min/IP.
- **Page Rule** `*/api/v1/admin/*` — Country-allowlist (VN + ops office IPs); WAF Managed Ruleset on; bot challenge "Managed".
- **Firewall Rule**: block requests where `cf.threat_score > 20` on auth endpoints.
- **Always Use HTTPS** + **HSTS Preload** on.
- **Cache rule**: bypass cache for `/api/*`, `/_next/data/*`.

### Docker secrets

Sensitive env vars must NOT be in `.env` files for production:
- `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`
- `JWT_PRIVATE_KEY` (mount as `/run/secrets/jwt_private.pem` instead)
- `OIDC_CLIENT_SECRET`
- `REDIS_PASSWORD`
- `MINIO_ROOT_PASSWORD` / `MINIO_SECRET_KEY`

Use either Docker Swarm `secrets:` or a vault sidecar; pass into the container as a mounted file, not env. Update each service config to prefer `*_FILE` env (read file content) over the plain env value.

### Production compose

In `src/docker-compose.yml`, the `ports:` mapping on `mysql`, `redis`, `minio` services exposes them to the host. This is fine for development but **MUST be removed in production**: only the internal `private-dating-network` should reach them. Use `src/docker-compose.dev.yml` override for local port exposure.
