# Private LevelUp Dating — Hướng Dẫn Build

## Yêu cầu

| Tool | Phiên bản tối thiểu |
|------|---------------------|
| Docker Desktop | 24.x + |
| Docker Compose | v2.x |
| Go | 1.22+ (để build local) |
| Flutter SDK | 3.19+ |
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

## Bước 5 — Build Flutter App

### Android (test trên emulator hoặc thiết bị thật)

```bash
cd mobile

# Install dependencies
flutter pub get

# Run trên emulator (phải có Android emulator đang chạy)
flutter run

# Hoặc build APK để test
flutter build apk --debug
# APK ở: build/app/outputs/flutter-apk/app-debug.apk
```

### iOS (chỉ trên macOS)

```bash
cd mobile
flutter pub get
open ios/Runner.xcworkspace  # Mở Xcode để cấu hình signing
flutter run -d ios
```

---

## Cấu hình Backend URL cho Flutter (Local Test)

Mở file `mobile/lib/core/constants.dart`:

```dart
class AppConstants {
  // Khi test local với emulator Android: dùng 10.0.2.2 (loopback của host)
  static const String baseUrl = 'http://10.0.2.2:80';
  
  // Khi test local với thiết bị thật hoặc iOS simulator: dùng IP của máy
  // static const String baseUrl = 'http://192.168.1.x:80';
  
  // Production
  // static const String baseUrl = 'https://api.privatelevelup.dating';
}
```

---

## Cấu hình SSO (OIDC) cho local test

Vì app dùng OIDC/PKCE với company SSO, để test local bạn có 2 lựa chọn:

### Option A: Mock SSO (nhanh, chỉ để dev)
Sửa `auth-svc/internal/service/oidc_service.go` để bypass SSO:
```go
// Thêm mock endpoint trong dev mode
func (s *OIDCService) MockLogin(userID string) (*OIDCUserInfo, error) {
    return &OIDCUserInfo{
        Sub:   userID,
        Email: userID + "@company.com",
    }, nil
}
```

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
Cấu hình `.env`:
```
OIDC_ISSUER=http://localhost:8080/realms/company
OIDC_CLIENT_ID=private-levelup-dating-app
OIDC_CLIENT_SECRET=keycloak_client_secret
```

---

## Cấu trúc thư mục Source Code

```
src/
├── backend/
│   ├── auth-svc/          Go/Gin — Authentication, OIDC/PKCE, JWT (port 8001)
│   ├── identity-svc/      Go/Fiber — HR verification (port 8002)
│   ├── profile-svc/       Go/Fiber — Profiles, avatars (port 8003)
│   ├── matching-svc/      Go/Fiber — AI suggestions (port 8004)
│   ├── room-svc/          Go/Fiber — Chat, WebSocket, rooms (port 8005)
│   └── admin-svc/         Go/Fiber — Moderation, reports (port 8006)
├── database/
│   └── init/
│       ├── 01_schema.sql  Schema (copy từ ../schema.sql)
│       └── 02_seed.sql    Seed data (interests, values, icebreakers)
├── mobile/
│   └── lib/
│       ├── main.dart
│       ├── app.dart        GoRouter setup
│       ├── core/           DioClient, Constants, Theme
│       ├── models/         User, Suggestion, Room models
│       ├── providers/      Riverpod providers
│       ├── screens/        UI screens
│       └── widgets/        Reusable widgets
├── nginx/
│   └── nginx.conf          API Gateway config
├── scripts/
│   ├── setup.sh            First-time setup
│   ├── gen_jwt_keys.sh     Generate RSA keys
│   └── migrate.sh          Run DB migrations
├── docker-compose.yml
├── docker-compose.dev.yml
├── .env.example
├── Makefile
└── SETUP_GUIDE.md          (tài liệu này)
```

---

## Makefile Commands

```bash
make build         # Build tất cả Docker images
make up            # Start tất cả services
make down          # Stop tất cả services
make dev           # Start ở dev mode (expose ports trực tiếp)
make logs          # Tail logs tất cả services
make migrate       # Chạy DB migrations
make seed          # Chạy seed data
make test          # Chạy tests
make clean         # Xóa containers + volumes
make gen-jwt-keys  # Generate JWT RSA keys
make flutter-build # Build Flutter app
make flutter-run   # Run Flutter app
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

### Flutter không thấy API
```bash
# Kiểm tra ngrok hoặc đổi baseUrl sang IP máy thật
# Android emulator: 10.0.2.2 = localhost của host
# iOS simulator: localhost hoặc 127.0.0.1
```

### JWT key không tìm thấy
```bash
# Tạo lại keys
bash scripts/gen_jwt_keys.sh
# Kiểm tra secrets/
ls -la secrets/
```
