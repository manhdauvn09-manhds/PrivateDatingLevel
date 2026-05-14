# Deploy scripts

PowerShell scripts để build + deploy PLD prod stack từ Windows local PC.

## Quick start

Từ thư mục gốc repo (PowerShell):

```powershell
# 1. Build images (~5-10 phút lần đầu, ~1-2 phút cached)
.\scripts\build-prod.ps1

# 2. Deploy lên server (cần SSH key đã setup)
.\scripts\deploy-prod.ps1 -Server 77.42.35.9 -User root
```

## Scripts

### `build-prod.ps1`

Build 7 image (`web` + 6 Go service) cho production.

| Flag | Default | Mô tả |
|------|---------|-------|
| `-NoCache` | — | Force rebuild from scratch |
| `-SkipValidate` | — | Bỏ qua `docker compose config` validation |
| `-Service <name>` | (all) | Build chỉ 1 service (vd `-Service web`) |
| `-Tag <name>` | `prod` | Tag image |
| `-ComposeFile <path>` | `src/docker-compose.prod.yml` | Custom compose file |
| `-EnvFile <path>` | `src/.env.prod` | Custom env file |

**Output**: progress 6 step + bảng kết quả + image sizes.

**Ví dụ**:
```powershell
# Full rebuild
.\scripts\build-prod.ps1 -NoCache

# Chỉ rebuild web sau khi sửa code FE
.\scripts\build-prod.ps1 -Service web
```

### `deploy-prod.ps1`

Transfer images + restart stack trên server.

| Flag | Default | Mô tả |
|------|---------|-------|
| `-Server <ip>` | `77.42.35.9` | Target VPS IP |
| `-User <name>` | `root` | SSH user |
| `-KeyPath <path>` | `$HOME\.ssh\id_rsa` | SSH private key |
| `-Mode save\|registry` | `save` | save = docker save+scp; registry = pull from registry |
| `-RemoteDir <path>` | `/opt/apps/pld` | Remote workdir |
| `-Tag <name>` | `prod` | Image tag |
| `-DryRun` | — | In commands ra mà không exec |

**Mode `save` (default)**:
1. `docker save` mỗi image → `.tar.gz`
2. `scp` lên server
3. `docker load` trên server
4. Sync `docker-compose.prod.yml` + `nginx.conf`
5. `docker compose up -d --no-deps web auth-svc ... nginx` (giữ Redis/MinIO)
6. Smoke check `http://127.0.0.1:18080/healthz`

**Mode `registry`** (nâng cao):
- Bác phải `docker login <registry>` + `docker push` trước
- Script chỉ sync compose + restart trên server

## Prerequisites

### Trên Windows local PC

1. **Docker Desktop** đang chạy
2. **OpenSSH client** (Windows 10+ có sẵn, nếu chưa: Settings → Optional features → OpenSSH Client)
3. **SSH key** đã tạo: `ssh-keygen -t ed25519 -f $HOME\.ssh\id_rsa`
4. **Public key đã copy lên server**: `ssh-copy-id -i $HOME\.ssh\id_rsa.pub root@77.42.35.9` (Linux/Mac) hoặc paste manual vào `/root/.ssh/authorized_keys` trên server.

### Trên VPS 77.42.35.9

1. **Docker + docker compose plugin** cài sẵn
2. Folder `/opt/apps/pld/src/` tồn tại + có `.env.prod` đã fill secret
3. `/var/data/pld/{redis,minio,secrets,nginx/logs}` đã tạo
4. JWT keypair đã generate ở `/var/data/pld/secrets/`

Tham chiếu chi tiết: [MULTI_APP_DEPLOY.md](../MULTI_APP_DEPLOY.md)

## Troubleshooting

### "Docker daemon not responding"
→ Docker Desktop chưa start. Mở từ Start menu.

### "ssh not on PATH"
→ Cài OpenSSH Client trong Windows Settings.

### "Cannot ssh to root@77.42.35.9"
→ Check firewall server cho phép port 22 từ IP nhà bác. Check SSH key đã ở `authorized_keys` server.

### Build fail 1 service
→ Re-run: `.\scripts\build-prod.ps1 -Service <name> -NoCache`

### Deploy fail, container không lên
```powershell
# SSH vào server xem log
ssh root@77.42.35.9 "cd /opt/apps/pld/src && docker compose -f docker-compose.prod.yml logs --tail 100"
```

## ExecutionPolicy

Nếu PowerShell báo "running scripts is disabled":
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-prod.ps1
```

Hoặc set lifetime cho session hiện tại:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
```
