# Deploy scripts

PowerShell scripts cho Windows local PC.

## 🎯 Script chính: `deploy-to-server.ps1` (end-to-end)

Build + restart **trên server qua SSH**. Local PC chỉ cần `ssh`.

```powershell
# Lần đầu (sau khi setup server)
.\scripts\deploy-to-server.ps1

# Với option
.\scripts\deploy-to-server.ps1 -Server 77.42.35.9 -User root
.\scripts\deploy-to-server.ps1 -DryRun         # in commands, không exec
.\scripts\deploy-to-server.ps1 -SkipBuild      # chỉ restart, không build
.\scripts\deploy-to-server.ps1 -NoCache        # rebuild from scratch
.\scripts\deploy-to-server.ps1 -SkipPull       # giữ code hiện tại, không git pull
```

### 6 step
1. **Local prereq**: ssh có trong PATH + SSH key tồn tại
2. **Remote probe**: SSH OK, docker + compose plugin có sẵn, `.env.prod` đã có
3. **git pull origin master** trên server (`-SkipPull` để bỏ qua)
4. **docker compose build** trên server (`-SkipBuild` để bỏ qua, `-NoCache` để bust cache)
5. **docker compose up -d --no-deps web auth-svc ... nginx** — hot-swap app containers, **KHÔNG đụng** redis/minio → data persist
6. **Smoke check**: probe `http://127.0.0.1:18080/healthz` trên server

### Output mẫu
```
===================================================================
 PLD Deploy -> root@77.42.35.9:/opt/apps/pld
===================================================================
[STEP] Step 1/6 - Local prerequisites
  [OK]   ssh found
  [OK]   SSH key: C:\Users\ManhDS\.ssh\id_rsa
[STEP] Step 2/6 - Probe remote host + docker
  [OK]   SSH reachable
  [OK]   Remote docker + compose available
  ...
[OK] DEPLOY COMPLETE -- 04:12 elapsed
```

---

## Setup lần đầu trên server (one-time)

Trước khi chạy `deploy-to-server.ps1` lần đầu:

### 1. SSH key từ Windows
```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\id_rsa
type $HOME\.ssh\id_rsa.pub | ssh root@77.42.35.9 "cat >> ~/.ssh/authorized_keys"
```

### 2. Trên server 77.42.35.9
```bash
# Docker
curl -fsSL https://get.docker.com | sh

# Clone repo
sudo mkdir -p /opt/apps && sudo chown $USER /opt/apps
cd /opt/apps
git clone https://github.com/manhdauvn09-manhds/PrivateDatingLevel.git pld
cd pld

# Data folders (Docker container chạy UID 10001)
sudo mkdir -p /var/data/pld/{redis,minio,secrets,nginx/logs}
sudo chown -R 10001:10001 /var/data/pld/{redis,minio}
sudo chmod 700 /var/data/pld/secrets

# Generate secrets
openssl rand -hex 32      # SERVER_PEPPER
openssl rand -hex 32      # AES_KEY
openssl rand -hex 24      # ADMIN_SECRET_PATH
openssl rand -base64 32   # REDIS_PASSWORD
openssl rand -base64 32   # MINIO_ROOT_PASSWORD

# JWT keypair
sudo openssl genrsa -out /var/data/pld/secrets/jwt-private.pem 2048
sudo openssl rsa -in /var/data/pld/secrets/jwt-private.pem -pubout \
                 -out /var/data/pld/secrets/jwt-public.pem
sudo chmod 600 /var/data/pld/secrets/jwt-private.pem

# .env.prod
cp src/.env.prod.example src/.env.prod
nano src/.env.prod   # fill tất cả CHANGE_ME
```

Sau khi xong → quay về Windows chạy `.\scripts\deploy-to-server.ps1`.

Chi tiết hơn: [../MULTI_APP_DEPLOY.md](../MULTI_APP_DEPLOY.md).

---

## Scripts khác (optional)

### `build-prod.ps1` — Build LOCAL trên Windows
Chỉ khi bác muốn test build trên máy mình trước khi deploy.
Yêu cầu Docker Desktop chạy.

```powershell
.\scripts\build-prod.ps1
.\scripts\build-prod.ps1 -Service web -NoCache
```

### `deploy-prod.ps1` — Build local + scp image lên server (legacy)
Cho trường hợp server không có git/build deps. Dùng `docker save` →
`scp` → `docker load`. **Chậm hơn deploy-to-server.ps1** vì transfer
image binary.

---

## Troubleshooting

| Lỗi | Fix |
|-----|-----|
| `ssh not on PATH` | Settings → Apps → Optional features → Add OpenSSH Client |
| `Cannot ssh to root@...` | Firewall server cho phép port 22 từ IP nhà bác; public key ở `authorized_keys` |
| `Remote compose file missing` | Lần đầu: SSH vào server clone repo `/opt/apps/pld` |
| `Remote .env.prod missing` | SSH vào server: `cp src/.env.prod.example src/.env.prod && nano src/.env.prod` |
| `git pull failed` | Repo private: setup deploy key hoặc PAT trên server (`git config credential.helper store`) |
| `docker build failed` | `-NoCache` rebuild; SSH vào server xem `docker compose logs` |
| `Healthz not OK` | Đợi 30s rồi probe lại; SSH xem logs |
| `running scripts is disabled` | `powershell -ExecutionPolicy Bypass -File .\scripts\deploy-to-server.ps1` |

---

## ExecutionPolicy bypass

```powershell
# Một lần cho session:
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
.\scripts\deploy-to-server.ps1

# Hoặc lệnh trực tiếp:
powershell -ExecutionPolicy Bypass -File .\scripts\deploy-to-server.ps1
```
