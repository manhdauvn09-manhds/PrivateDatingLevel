# Private LevelUp Dating — Hướng Dẫn Build (v2.0 — Web)

> **Thay đổi so với v1**: Frontend chuyển từ Flutter mobile sang **Web (Next.js 14)**. Native iOS/Android sẽ làm sau (xem [WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)).

## Yêu cầu

| Tool | Phiên bản tối thiểu |
|------|---------------------|
| Docker Desktop | 24.x + |
| Docker Compose | v2.x |
| Go | 1.22+ (để build local backend) |
| Node.js | 20 LTS (để build web frontend) |
| pnpm | 9.x |
| OpenSSL | bất kỳ (để gen JWT keys) |
| make | GNU Make |

---

## Bước 1 — Chuẩn bị môi trường

```bash
cd e:/SourceCode/PrivateDatingLevel/src

# Copy file env
cp .env.example .env

# Tạo RSA key cho JWT (QUAN TRỌNG — phải làm trước khi build)
bash scripts/gen_jwt_keys.sh
# Keys được tạo tại: secrets/jwt_private.pem, secrets/jwt_public.pem
```

---

## Bước 2 — Copy schema.sql vào database/init

```bash
# Schema.sql đã có ở thư mục gốc, copy vào init
cp ../schema.sql database/init/01_schema.sql
```

---

## Bước 3 — Build & Start tất cả services

```bash
# Build tất cả Docker images
make build

# Start services (MySQL, Redis, MinIO + all 6 Go services + Nginx)
make up

# Xem logs
make logs
```

Sau khi `make up`, hệ thống sẽ:
1. Khởi động MySQL 8.0 và tự động chạy `database/init/01_schema.sql` + `02_seed.sql`
2. Khởi động Redis 7
3. Khởi động MinIO (object storage cho avatars)
4. Build và start 6 Go microservices
5. Start Nginx làm API Gateway trên cổng 80

---

## Bước 4 — Kiểm tra services

```bash
# Health check tất cả services
curl http://localhost/api/v1/auth/health        # → {"status":"ok","service":"auth-svc"}
curl http://localhost/api/v1/profile/health     # → {"status":"ok","service":"profile-svc"}
curl http://localhost/api/v1/matching/health    # → {"status":"ok","service":"matching-svc"}
curl http://localhost/api/v1/rooms/health       # → {"status":"ok","service":"room-svc"}

# Kiểm tra MinIO console
open http://localhost:9001
# Login: minioadmin / minioadmin123

# Kiểm tra database
docker exec -it private-dating-mysql mysql -uroot -psecret_root_pass dating_zone -e "SHOW TABLES;"
```

---

## Bước 5 — Build Web App (Next.js)

```bash
cd src/web

# Cài dependencies
pnpm install

# Tạo file env
cp .env.example .env.local
# Chỉnh NEXT_PUBLIC_API_BASE_URL=http://localhost:80
#       OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, OIDC_ISSUER
#       SESSION_SECRET (random 32+ bytes)

# Chạy dev server
pnpm dev
# Mở http://localhost:3000

# Hoặc build production
pnpm build && pnpm start

# Hoặc dùng Docker (recommended cho stack tích hợp)
docker compose up web -d
# Web sẽ được serve qua Nginx tại http://localhost/
```

### Tooling

```bash
pnpm lint            # ESLint
pnpm typecheck       # tsc --noEmit
pnpm test            # Vitest unit tests
pnpm test:e2e        # Playwright E2E
pnpm storybook       # (nếu setup)
pnpm gen:api-types   # Generate TS types từ OpenAPI spec
```

---

## Cấu hình Backend URL cho Web (Local Test)

Mở file `src/web/.env.local`:

```bash
# Browser gọi Next.js Route Handlers (BFF) — same-origin
NEXT_PUBLIC_API_BASE_URL=/api

# Next.js server-side gọi backend qua Docker network
BACKEND_BASE_URL=http://nginx:80      # khi chạy trong docker compose
# BACKEND_BASE_URL=http://localhost:80 # khi chạy `pnpm dev` ngoài docker

WS_URL=ws://localhost/ws
SSE_URL=/api/sse

# OIDC (xem phần SSO bên dưới)
OIDC_ISSUER=http://localhost:8080/realms/company
OIDC_CLIENT_ID=private-levelup-web
OIDC_CLIENT_SECRET=keycloak_client_secret
OIDC_REDIRECT_URI=http://localhost:3000/api/auth/callback

# Cookie session
SESSION_SECRET=please-change-32-bytes-random-string
COOKIE_DOMAIN=localhost
COOKIE_SECURE=false   # true trên prod (HTTPS)
```

---

## Cấu hình SSO (OIDC) cho local test

Web dùng OIDC/PKCE qua **Authorization Code Flow** (server-side, BFF). Để test local bạn có 2 lựa chọn:

### Option A: Mock SSO (nhanh, chỉ để dev)
Bật cho phép mock trong `auth-svc/internal/service/oidc_service.go`:
```go
// Thêm endpoint POST /api/v1/auth/dev-login (chỉ bật khi APP_ENV=dev)
func (s *OIDCService) MockLogin(userID string) (*OIDCUserInfo, error) {
    return &OIDCUserInfo{
        Sub:   userID,
        Email: userID + "@company.com",
    }, nil
}
```
Next.js page `/sign-in` thêm button “Dev login” gọi POST `/api/auth/dev-login` (chỉ hiện khi `NODE_ENV=development`).

### Option B: Keycloak local (full OIDC)
Thêm Keycloak vào docker-compose:
```yaml
keycloak:
  image: quay.io/keycloak/keycloak:24.0
  command: start-dev
  environment:
    KEYCLOAK_ADMIN: admin
    KEYCLOAK_ADMIN_PASSWORD: admin
  ports:
    - "8080:8080"
```
Cấu hình client trong Keycloak admin UI:
- Client ID: `private-levelup-web`
- Client authentication: ON
- Valid redirect URIs: `http://localhost:3000/api/auth/callback`
- Web origins: `http://localhost:3000`

---

## Cấu trúc thư mục Source Code

```
src/
├── backend/
│   ├── auth-svc/          Go/Gin — Authentication, OIDC/PKCE, JWT (port 8001)
│   ├── identity-svc/      Go/Fiber — HR verification (port 8002)
│   ├── profile-svc/       Go/Fiber — Profiles, avatars (port 8003)
│   ├── matching-svc/      Go/Fiber — AI suggestions (port 8004)
│   ├── room-svc/          Go/Fiber — Chat, WebSocket, SSE, rooms (port 8005)
│   └── admin-svc/         Go/Fiber — Moderation, reports (port 8006)
├── database/
│   └── init/
│       ├── 01_schema.sql  Schema (copy từ ../schema.sql)
│       └── 02_seed.sql    Seed data (interests, values, icebreakers)
├── web/                   ← NEW: Next.js 14 web frontend (thay cho mobile/)
│   ├── src/
│   │   ├── app/           App Router (page.tsx, layout.tsx, route.ts)
│   │   │   ├── (public)/      Auth, onboarding
│   │   │   ├── (app)/         End-user (45 screens)
│   │   │   ├── (admin)/       Admin panel
│   │   │   └── api/           Route Handlers (BFF proxy)
│   │   ├── components/    UI / feature / layout
│   │   ├── hooks/         use-websocket, use-sse, use-auth
│   │   ├── lib/           api client, stores, ws manager
│   │   ├── types/         API types (generated từ OpenAPI)
│   │   ├── messages/      i18n (vi.json, en.json)
│   │   └── middleware.ts  Auth guard
│   ├── public/            Static assets, favicon, manifest.json
│   ├── tests/             Vitest + Playwright
│   ├── next.config.mjs
│   ├── tailwind.config.ts
│   ├── package.json
│   └── Dockerfile
├── nginx/
│   └── nginx.conf          API Gateway + serve web (upstream `web:3000`)
├── scripts/
│   ├── setup.sh            First-time setup
│   ├── gen_jwt_keys.sh     Generate RSA keys
│   └── migrate.sh          Run DB migrations
├── docker-compose.yml      Thêm service `web` (Next.js)
├── docker-compose.dev.yml
├── .env.example
├── Makefile
└── SETUP_GUIDE.md          (tài liệu này)
```

> **Lưu ý**: Thư mục `mobile/` (Flutter) vẫn được giữ trong workspace như tài liệu tham khảo cho phase native sau này.

---

## Makefile Commands

```bash
make build         # Build tất cả Docker images (backend + web)
make up            # Start tất cả services
make down          # Stop tất cả services
make dev           # Start ở dev mode (expose ports trực tiếp)
make logs          # Tail logs tất cả services
make migrate       # Chạy DB migrations
make seed          # Chạy seed data
make test          # Chạy tests (backend + web)
make clean         # Xóa containers + volumes
make gen-jwt-keys  # Generate JWT RSA keys
make web-dev       # cd src/web && pnpm dev (hot reload)
make web-build     # cd src/web && pnpm build
make web-lint      # cd src/web && pnpm lint && pnpm typecheck
```

---

## API Endpoints tổng quan

| Service | Base Path | Port |
|---------|-----------|------|
| auth-svc | `/api/v1/auth/` | 8001 |
| identity-svc | `/api/v1/identity/` | 8002 |
| profile-svc | `/api/v1/profile/` | 8003 |
| matching-svc | `/api/v1/suggestions/`, `/api/v1/interactions/` | 8004 |
| room-svc | `/api/v1/friend-requests/`, `/api/v1/friend-rooms/` | 8005 |
| admin-svc | `/api/v1/reports/`, `/api/v1/admin/` | 8006 |
| WebSocket | `ws://localhost/ws?token=JWT` | 8005 |

---

## Troubleshooting

### MySQL không khởi động được
```bash
docker logs private-dating-mysql
# Xóa volume và thử lại
make clean && make up
```

### Services không kết nối được Redis/MySQL
```bash
# Kiểm tra network
docker network inspect private-dating-network
# Kiểm tra health check
docker ps --format "table {{.Names}}\t{{.Status}}"
```

### Web không thấy API
```bash
# Browser gọi vào `/api/...` của Next.js (BFF), Next.js proxy sang Go.
# Nếu gặp CORS error → kiểm tra:
#   1. NEXT_PUBLIC_API_BASE_URL=/api  (không phải http://localhost:80)
#   2. BACKEND_BASE_URL trỏ đúng nginx container
#   3. Cookie domain khớp với origin
# WebSocket: mở DevTools → Network → WS, kiểm tra upgrade 101
```

### JWT key không tìm thấy
```bash
# Tạo lại keys
bash scripts/gen_jwt_keys.sh
# Kiểm tra secrets/
ls -la secrets/
```
