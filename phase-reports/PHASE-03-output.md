# PHASE-03 Report — Backend Adjustments (BFF-ready APIs + SSE)
**Date**: 2026-05-02
**Status**: ✅ Done (build/test gates deferred to CI — Go toolchain không có local)

## 1. Scope đã làm

**File mới tạo**:
- [src/openapi.yaml](../src/openapi.yaml) — OpenAPI 3.0.3, freeze contract cho FE generate types ở PHASE-04.
- [src/backend/auth-svc/internal/handler/dev_login.go](../src/backend/auth-svc/internal/handler/dev_login.go) — `POST /api/v1/auth/dev-login` (404 trong production).
- [src/backend/auth-svc/internal/config/config_test.go](../src/backend/auth-svc/internal/config/config_test.go) — table-driven test cho `IsAllowedRedirectURI`.
- [src/backend/room-svc/internal/handler/sse_handler.go](../src/backend/room-svc/internal/handler/sse_handler.go) — `GET /api/v1/sse/notifications` (Redis Pub/Sub `notify:{userID}` + heartbeat 25s).

**File sửa**:
- [src/backend/auth-svc/internal/config/config.go](../src/backend/auth-svc/internal/config/config.go) — thêm `OIDCRedirectURIs []string`, `DevLoginEnabled bool`, hàm `IsAllowedRedirectURI()`.
- [src/backend/auth-svc/internal/service/jwt_service.go](../src/backend/auth-svc/internal/service/jwt_service.go) — refresh-token family tracking + reuse detection (RFC 6819 §5.1.5).
- [src/backend/auth-svc/internal/service/oidc_service.go](../src/backend/auth-svc/internal/service/oidc_service.go) — gọi `IsAllowedRedirectURI` trong `ExchangeCodeForToken`.
- [src/backend/auth-svc/cmd/server/main.go](../src/backend/auth-svc/cmd/server/main.go) — route `/auth/oidc/exchange` + `/auth/dev-login`.
- [src/backend/room-svc/internal/middleware/jwt_auth.go](../src/backend/room-svc/internal/middleware/jwt_auth.go) — `extractToken` chấp nhận header/query/cookie `pld_session`.
- [src/backend/room-svc/cmd/server/main.go](../src/backend/room-svc/cmd/server/main.go) — wire SSE handler + CORS allow `http://localhost:3000` + `AllowCredentials`.
- [src/nginx/nginx.conf](../src/nginx/nginx.conf) — block `/api/v1/sse/*` proxy (buffering off, read_timeout 3600s).

## 2. Quyết định kỹ thuật

- **Refresh-token family**: lưu `refresh_family:{userID}` (Redis SET) + `refresh_used:{jti}` (TTL = remaining lifetime). Chi phí Redis O(số token active/user). Đơn giản hơn DB.
- **OIDC redirect_uri allowlist**: exact match (không wildcard) đúng OIDC Core §3.1.2.1. Multi-URI qua env CSV `OIDC_REDIRECT_URIS`.
- **Dev-login fail-closed**: handler check `DevLoginEnabled` trong runtime + `Load()` ép `false` nếu `APP_ENV == "production"` → defense in depth.
- **SSE format**: `event: notification\ndata: {json}\n\n`; comment `: keep-alive` mỗi 25s (giữa interval của reverse proxies thường ≤ 60s).
- **Cookie auth cho WS**: priority header > query > cookie. Giữ tương thích mobile cũ + cho phép Next.js BFF dùng cookie.
- **Không dùng Server-Sent Events qua gofiber sse helper**: dùng trực tiếp `c.Context().SetBodyStreamWriter` (fasthttp) — kiểm soát được flush/heartbeat.

## 3. Gates

| Gate                | Kết quả  | Ghi chú |
|---------------------|----------|---------|
| Lint Go             | ⏸ defer  | Go chưa cài local; CI matrix Go sẽ verify ở PHASE-04. |
| Build Go            | ⏸ defer  | Như trên. |
| Unit tests          | ⚠ partial | Viết `config_test.go`; test JWT family cần miniredis → PHASE-04. |
| Lint web            | n/a      | Không động đến web ở phase này. |
| Security audit (S5) | ✅ done   | 5 entry mới trong [ImproveSecurityDocument.md](../ImproveSecurityDocument.md). |
| Convention (S6)     | ✅ done   | 3 entry mới trong [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md). |

## 4. Bug đã log

5 entry PHASE-03 trong [BugList.md](../BugList.md): refresh reuse, redirect allowlist, WS cookie, Go local toolchain (accepted).

## 5. Doc liên-phase

- Contract OpenAPI ổn định cho PHASE-04 generate types.
- Cookie name `pld_session` chốt — PHASE-06 (BFF) sẽ set/read.
- Channel Redis `notify:{userID}` chốt — PHASE-12 (notifications/SSE FE) sẽ subscribe.

## 6. Pending / theo dõi

- PHASE-04: thêm Go matrix vào CI (`web-ci.yml` → `ci.yml`), thêm miniredis, viết test reuse detection.
- PHASE-06: env `OIDC_REDIRECT_URIS` cần list cả URL Next.js BFF callback.
- PHASE-12: client SSE `EventSource` + auto-reconnect on close.

## 7. Câu hỏi cho user

OK PHASE-04 (App Shell + Layout + Theme + i18n)?
