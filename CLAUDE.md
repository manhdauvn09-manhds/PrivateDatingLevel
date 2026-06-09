# PLD (Private Dating Level) — Project Knowledge

> ⚠️ **GROUND TRUTH (2026-06-09)** — single source of truth. Mọi reference đến
> `77.42.35.9`/`aetheria-9`/`62.238.28.106` là phế liệu (cả 2 server cũ đã xoá 2026-06-04).

> ⚠️ **CURRENT STATE**: PLD stack đang **STOP có chủ ý** trên mcp-80 để nhường RAM
> cho việc khác. Server_health sẽ báo `UNHEALTHY` / `NOT FOUND` — **không phải bug**.

## Where things live

| | |
|---|---|
| Server | **mcp-80** = `65.108.62.80` |
| workDir | `/opt/apps/pld/src` |
| Compose file | mặc định (`docker-compose.yml`) |
| Branch | `master` (`gitPull: false`) |
| Entry port | `9600` (`pld_nginx`) → router cho các microservice |
| Containers | `pld_nginx`, `pld_web`, `pld_auth`, `pld_identity`, `pld_profile`, `pld_matching`, `pld_room`, `pld_admin` |
| Public | confirm subdomain qua host nginx vhost |

## Database & Storage

| | |
|---|---|
| MySQL | `149.28.152.221:3306`, user `pld_user@65.108.62.80` (grant đã siết) |
| MinIO | bind `/var/data/pld/minio` (copy từ aetheria-9 cũ 2026-06-03). KHÔNG đụng. |
| Redis | bind `/var/data/pld` (cache + session). KHÔNG đụng. |

## Lessons (fix đã apply)

- ✅ `pld_profile` thiếu `import "fmt"` → đã fix commit **`c9ce456`**, rebuild từ source.
- ⚠️ `identity-svc` còn legacy `DB_HOST` env trong code — fallback OK nhưng nên dọn.

## Deploy (khi bật lại)

```
MCP `deploy` { server_id: "mcp-80", app_id: "pld-nginx" }     ← entry
MCP `deploy` { server_id: "mcp-80", app_id: "pld-web" }
MCP `deploy` { server_id: "mcp-80", app_id: "pld-auth" }
MCP `deploy` { server_id: "mcp-80", app_id: "pld-identity" }
MCP `deploy` { server_id: "mcp-80", app_id: "pld-profile" }
MCP `deploy` { server_id: "mcp-80", app_id: "pld-matching" }
MCP `deploy` { server_id: "mcp-80", app_id: "pld-room" }
MCP `deploy` { server_id: "mcp-80", app_id: "pld-admin" }
```

`gitPull=false`. Push code qua MCP `write_file`.

## KHÔNG

- ❌ Chạy bất kỳ `.ps1` deploy script còn nhắc `aetheria-9`/`77.42.35.9` — server đã chết.
- ❌ Đụng `/var/data/pld/minio` hoặc `/var/data/pld` (redis) — mất data người dùng.
- ❌ Đổi DB grant `pld_user` về `'%'`.
- ❌ Start container nginx riêng ngoài `pld_nginx` (`pld_nginx` chỉ bind port nội bộ 9600, không bind 80/443).

## Phế liệu — ignore
Toàn bộ file `.md`, `.ps1` còn nhắc aetheria-9 / 77.42.35.9.
