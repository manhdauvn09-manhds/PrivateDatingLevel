# Multi-App Deploy Guide — 1 server, 2 apps (Aetheria + PrivateDatingLevel)

> Server IP: `77.42.35.9`. Cloud DB external (managed MySQL). Two apps share
> the same VPS but stay isolated via separate Docker networks + dedicated
> host-localhost ports + a host-level reverse proxy.

## 1. Architecture overview

```
                              ┌──────────────────────────────────────────────┐
                              │              VPS  77.42.35.9                 │
                              │                                              │
[Internet]                    │  ┌──────────────────────────────────────┐   │
   │                          │  │ HOST nginx (or Cloudflare Tunnel)    │   │
   │  HTTPS via               │  │  :80, :443                           │   │
   │  Cloudflare              │  │   ├── aetheria.allin1site.com        │   │
   ▼                          │  │   │     → 127.0.0.1:18081            │   │
[Cloudflare] ────────────────►│  │   └── privatedatinglevelup.allin1…   │   │
   (TLS, WAF, DDoS,           │  │         → 127.0.0.1:18080            │   │
    bot mgmt)                 │  └──────────────────────────────────────┘   │
                              │                                              │
                              │  ┌──── pld-internal (docker network) ────┐  │
                              │  │  pld_nginx :80 (host: 127.0.0.1:18080)│  │
                              │  │  pld_web :3000   pld_auth :8001 ...   │  │
                              │  │  pld_redis      pld_minio              │  │
                              │  └────────────────────────────────────────┘  │
                              │                                              │
                              │  ┌──── aetheria-internal ─────────────────┐  │
                              │  │  aether_nginx :80 (host:127.0.0.1:18081│  │
                              │  │  aether_web ...                        │  │
                              │  └────────────────────────────────────────┘  │
                              └──────────────────────────────────────────────┘
                                                  │
                                                  ▼
                              ┌──────────────────────────────────────────────┐
                              │  Cloud-managed MySQL                         │
                              │   - identity_zone (separate user)            │
                              │   - dating_zone                              │
                              │   - aetheria (separate DB / instance)        │
                              └──────────────────────────────────────────────┘
```

### Why this layout
- **DB ở Cloud** = bác không cần lo backup/HA của database.
- **Mỗi app 1 docker network riêng** = container của app này không gọi được container của app kia (zero attack surface giữa 2 app).
- **Host nginx (hoặc Cloudflare Tunnel)** chia traffic theo domain → forward về `127.0.0.1:18080` cho PLD, `127.0.0.1:18081` cho Aetheria.
- **Bind host localhost only** = port internal không bao giờ exposed ra Internet, chỉ Cloudflare / host nginx vào được.

---

## 2. Folder layout trên server `77.42.35.9`

```
/opt/apps/
  ├── pld/                          ← clone repo PrivateDatingLevel ở đây
  │   └── src/
  │       ├── docker-compose.prod.yml
  │       ├── .env.prod              ← KHÔNG commit
  │       ├── backend/...
  │       ├── web/...
  │       └── nginx/nginx.conf
  └── aetheria/                     ← clone repo Aetheria ở đây
      └── ...

/var/data/pld/                      ← persistent data PLD (backup ở đây)
  ├── redis/                        ← AOF appendonly file
  ├── minio/                        ← avatar bucket
  ├── secrets/                      ← jwt-private.pem, jwt-public.pem (mode 600)
  └── nginx/logs/

/var/data/aetheria/                 ← persistent data Aetheria
  └── ...

/etc/nginx/                         ← HOST nginx (route by domain)
  └── sites-enabled/
      ├── pld.conf                  ← server_name privatedatinglevelup... → :18080
      └── aetheria.conf             ← server_name aetheria... → :18081
```

---

## 3. Steps deploy lần đầu

### 3.1 Chuẩn bị server
```bash
# Cài Docker + compose
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Tạo data path persistence
sudo mkdir -p /var/data/pld/{redis,minio,secrets,nginx/logs}
sudo chown -R 10001:10001 /var/data/pld/{redis,minio}
sudo chmod 700 /var/data/pld/secrets

# Tạo data path Aetheria (tuỳ structure)
sudo mkdir -p /var/data/aetheria
```

### 3.2 Generate secrets
```bash
cd /opt/apps/pld/src
cp .env.prod.example .env.prod
nano .env.prod

# Generate strong secrets (paste vào .env.prod):
openssl rand -hex 32           # SERVER_PEPPER
openssl rand -hex 32           # AES_KEY
openssl rand -hex 24           # ADMIN_SECRET_PATH
openssl rand -base64 32        # REDIS_PASSWORD
openssl rand -base64 32        # MINIO_ROOT_PASSWORD / MINIO_SECRET_KEY

# JWT key pair (RS256):
openssl genrsa -out /var/data/pld/secrets/jwt-private.pem 2048
openssl rsa -in /var/data/pld/secrets/jwt-private.pem -pubout -out /var/data/pld/secrets/jwt-public.pem
sudo chmod 600 /var/data/pld/secrets/jwt-private.pem
sudo chmod 644 /var/data/pld/secrets/jwt-public.pem
```

### 3.3 Cloud DB setup
```sql
-- Trên cloud DB (RDS / DigitalOcean / Aiven):
CREATE DATABASE identity_zone CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE dating_zone   CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Apply schema:
mysql -h YOUR-CLOUD-DB.example.com -u root -p < src/database/init/01_schema.sql

-- Tạo user riêng cho identity và app (PHASE-19-sec schema GRANT):
CREATE USER 'pld_identity_user'@'%' IDENTIFIED BY 'STRONG_RANDOM_PWD_1';
CREATE USER 'pld_app_user'@'%'      IDENTIFIED BY 'STRONG_RANDOM_PWD_2';

GRANT ALL PRIVILEGES ON identity_zone.* TO 'pld_identity_user'@'%';
GRANT ALL PRIVILEGES ON dating_zone.*   TO 'pld_app_user'@'%';

-- Audit append-only:
REVOKE UPDATE, DELETE ON dating_zone.audit_logs FROM 'pld_app_user'@'%';
REVOKE UPDATE, DELETE ON identity_zone.verification_audit FROM 'pld_identity_user'@'%';

-- Identity-zone isolation: pld_app_user MUST NOT see identity_zone:
REVOKE ALL PRIVILEGES ON identity_zone.* FROM 'pld_app_user'@'%';

FLUSH PRIVILEGES;
```

### 3.4 Cloud DB allowlist firewall
- Whitelist source IP `77.42.35.9` trong cloud DB firewall.
- TLS-only: bật `require_secure_transport=ON` ở DB; thêm `&tls=true` vào DSN.

### 3.5 Build + start PLD
```bash
cd /opt/apps/pld/src
docker compose -f docker-compose.prod.yml --env-file .env.prod build
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail 50
```

### 3.6 Aetheria (riêng)
```bash
cd /opt/apps/aetheria
# Sửa docker-compose của Aetheria:
#  - network name khác `pld-internal` (e.g. `aetheria-internal`)
#  - container_name prefix `aether_` (không trùng `pld_`)
#  - host port bind 127.0.0.1:18081:80 (KHÔNG 18080)
#  - volume bind /var/data/aetheria/...
docker compose -f docker-compose.prod.yml up -d
```

### 3.6 HOST-level nginx (route theo domain)
```nginx
# /etc/nginx/sites-enabled/pld.conf
server {
    listen 80;
    listen 443 ssl http2;
    server_name privatedatinglevelup.allin1site.com
                api.privatedatinglevelup.allin1site.com
                admin.privatedatinglevelup.allin1site.com;

    ssl_certificate     /etc/letsencrypt/live/privatedatinglevelup.allin1site.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/privatedatinglevelup.allin1site.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:18080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # WebSocket support
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
    }
}

# /etc/nginx/sites-enabled/aetheria.conf
server {
    listen 80;
    listen 443 ssl http2;
    server_name aetheria.allin1site.com api.aetheria.allin1site.com;

    ssl_certificate     /etc/letsencrypt/live/aetheria.allin1site.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/aetheria.allin1site.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:18081;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

```bash
sudo certbot --nginx -d privatedatinglevelup.allin1site.com \
                    -d api.privatedatinglevelup.allin1site.com \
                    -d admin.privatedatinglevelup.allin1site.com
sudo certbot --nginx -d aetheria.allin1site.com -d api.aetheria.allin1site.com
sudo nginx -t && sudo systemctl reload nginx
```

> **Alternative (no host nginx)**: dùng **Cloudflare Tunnel** — cài `cloudflared`,
> map từng hostname tới `http://localhost:18080` / `http://localhost:18081`.
> Tunnel terminate ở Cloudflare edge, server không cần public 80/443.

---

## 4. Data persistence — KHÔNG mất khi redeploy

### 4.1 Quy tắc vàng
- **TẤT CẢ volume dùng bind mount** vào `/var/data/<app>/` (KHÔNG dùng anonymous volume).
- **Stop / restart** container không động đến `/var/data/`.
- **`docker compose down`** (KHÔNG dùng `-v`) → volumes survive.
- **`docker compose down -v`** → ⚠ XOÁ volumes — DỪNG TAY khi prod.

### 4.2 Path persistence cho PLD
| Path | Lưu gì | Backup priority |
|------|--------|------------------|
| `/var/data/pld/redis/` | Redis AOF (sessions, ratelimit, cache, idempotency keys) | Low (rebuildable) |
| `/var/data/pld/minio/` | Avatar + voice note objects | **HIGH** |
| `/var/data/pld/secrets/` | JWT keypair | **CRITICAL** (rotate-only) |
| `/var/data/pld/nginx/logs/` | Access log | Medium |
| Cloud MySQL | identity_zone + dating_zone | **CRITICAL** (managed by cloud DB backup) |

### 4.3 Redeploy mà KHÔNG mất data
```bash
cd /opt/apps/pld/src
git pull origin master
docker compose -f docker-compose.prod.yml --env-file .env.prod build
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-deps web auth-svc identity-svc profile-svc matching-svc room-svc admin-svc nginx
# ↑ chỉ recreate container app, KHÔNG đụng redis/minio
```

> Nếu cần update redis/minio image → backup TRƯỚC khi `up -d redis minio`.

### 4.4 Backup cron
```bash
sudo nano /etc/cron.daily/pld-backup
```
```bash
#!/bin/bash
set -e
DEST=/backup/pld/$(date -u +%Y%m%d)
mkdir -p "$DEST"

# MinIO objects (avatar bucket)
docker run --rm -v /var/data/pld/minio:/data -v "$DEST":/backup alpine \
  tar -czf /backup/minio.tar.gz -C /data .

# Redis AOF (consistent point-in-time via BGSAVE)
docker exec pld_redis redis-cli -a "$(grep REDIS_PASSWORD /opt/apps/pld/src/.env.prod | cut -d= -f2)" BGSAVE
sleep 5
cp /var/data/pld/redis/appendonly.aof "$DEST/redis-appendonly.aof"

# Secrets (rare but keep them backed up encrypted)
tar -czf "$DEST/secrets.tar.gz" -C /var/data/pld/secrets .

# Cloud MySQL: rely on managed DB snapshot — no action here.

# Retention: keep last 30 days
find /backup/pld -mindepth 1 -maxdepth 1 -mtime +30 -exec rm -rf {} \;
```
```bash
sudo chmod +x /etc/cron.daily/pld-backup
```

### 4.5 Restore
```bash
# MinIO restore
docker compose -f docker-compose.prod.yml stop minio
tar -xzf /backup/pld/YYYYMMDD/minio.tar.gz -C /var/data/pld/minio
docker compose -f docker-compose.prod.yml start minio

# Redis restore
docker compose -f docker-compose.prod.yml stop redis
cp /backup/pld/YYYYMMDD/redis-appendonly.aof /var/data/pld/redis/appendonly.aof
docker compose -f docker-compose.prod.yml start redis

# Cloud MySQL: restore from managed DB snapshot (point-and-click in cloud panel)
```

---

## 5. Cập nhật code (`git pull` → redeploy)

```bash
cd /opt/apps/pld/src
# 1. Pull code mới
git pull origin master

# 2. Build image mới (sẽ chỉ rebuild container có code đổi)
docker compose -f docker-compose.prod.yml --env-file .env.prod build

# 3. Replace container nóng (zero data loss vì bind mount)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --no-deps \
  web auth-svc identity-svc profile-svc matching-svc room-svc admin-svc nginx

# 4. Verify
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail 100 -f
curl -fsS https://privatedatinglevelup.allin1site.com/healthz
```

> Không bao giờ chạy `docker compose down -v` ở prod.

---

## 6. Cloudflare DNS + WAF

Trỏ A record:
```
privatedatinglevelup.allin1site.com         A   77.42.35.9   (proxy ON)
api.privatedatinglevelup.allin1site.com     A   77.42.35.9   (proxy ON)
admin.privatedatinglevelup.allin1site.com   A   77.42.35.9   (proxy ON)
aetheria.allin1site.com                     A   77.42.35.9   (proxy ON)
api.aetheria.allin1site.com                 A   77.42.35.9   (proxy ON)
```

WAF rules (xem `SECURITY.md` §PHASE-19-sec4):
- Rate-limit `*/api/v1/auth/*`: 5 req/min/IP
- Admin subdomain: country allowlist (VN + ops IP)
- Block `cf.threat_score > 20`

---

## 7. Checklist go-live

- [ ] Cloud DB tạo + schema applied + 2 user phân quyền + firewall allowlist 77.42.35.9
- [ ] `.env.prod` filled + secrets rotated từ template values
- [ ] JWT keypair generated, mode 600, ở `/var/data/pld/secrets/`
- [ ] `ADMIN_SECRET_PATH` set value mới (KHÔNG dùng giá trị từng leak)
- [ ] Cloudflare DNS + WAF rules apply
- [ ] Backup cron đã verify (test restore 1 lần)
- [ ] HOST nginx route 2 domain → 2 port internal
- [ ] Lighthouse / smoke test pass trên prod URL
- [ ] PWA icons file thật đã upload `/var/data/pld/web/icons/*.png` (hoặc thay trong build)
- [ ] Monitoring (optional MVP): basic uptime ping mỗi 5 min

---

## 8. Resource forecast (1 VPS 4 vCPU / 8GB RAM)

| Service | RAM est | CPU est |
|---------|---------|---------|
| pld_nginx | 32 MB | 0.05 |
| pld_web (Next.js) | 200 MB | 0.3 |
| 6 Go svc | ~80 MB × 6 = 480 MB | 0.4 |
| pld_redis | 80 MB | 0.05 |
| pld_minio | 150 MB | 0.05 |
| **PLD subtotal** | **~940 MB** | **~0.85 vCPU** |
| Aetheria (est) | ~1 GB | ~1 vCPU |
| OS + buffer | 1 GB | 0.3 |
| **Total** | **~3 GB / 8 GB** | **~2.2 / 4 vCPU** |

→ Headroom dư cho cả 2 app. Khi user PLD vượt 5k DAU mới cần scale.
