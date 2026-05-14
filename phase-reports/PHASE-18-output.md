# PHASE-18 Report — PWA + Performance + Security Audit + Production Deploy
**Date**: 2026-05-14
**Status**: ✅ **Done (code/config/docs)** — go-live cần verify trên web + sign-off + tag `v2.0.0`.

## 1. Scope đã làm

### 18a — PWA + Performance + A11y
**File mới:**
- [src/web/public/manifest.json](src/web/public/manifest.json) — PWA manifest (vi locale, dark theme, 3 icon entries).
- [src/web/public/sw.js](src/web/public/sw.js) — hand-written Service Worker 80 dòng:
  - Precache offline shell + manifest.
  - StaleWhileRevalidate cho `/_next/static`, fonts, icons.
  - NetworkFirst cho navigation HTML + offline fallback `/offline`.
  - HARD-EXCLUDE cache: `/api/sse/*`, `/api/admin/*`, `/api/auth/*`, `/api/notifications/*` (always live).
  - Web Push + notificationclick handlers.
- [src/web/src/components/providers/sw-register.tsx](src/web/src/components/providers/sw-register.tsx) — defer SW register qua `requestIdleCallback`.
- [src/web/src/app/offline/page.tsx](src/web/src/app/offline/page.tsx) — `force-static` offline fallback.
- [src/web/public/icons/README.md](src/web/public/icons/README.md) — hướng dẫn generate 3 icon (192/512/maskable).

**File sửa:**
- [src/web/src/app/layout.tsx](src/web/src/app/layout.tsx) — `Inter({ display: "swap", preload: true })`; thêm `metadata.manifest`, `appleWebApp`; tách `viewport` API (Next 14 yêu cầu); mount `<ServiceWorkerRegister />`.

### 18b — Security Audit
**File sửa:**
- [src/web/next.config.mjs](src/web/next.config.mjs) — CSP siết prod:
  - `script-src`: bỏ `'unsafe-eval'`; giữ `'unsafe-inline'` (Next hydration, log defer migrate nonce).
  - `connect-src` prod: `'self' <BACKEND_BASE_URL> <WS_BASE_URL>` thay vì wildcard.
  - Thêm `upgrade-insecure-requests`.
  - Thêm headers: `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`.
  - `Cache-Control: no-cache` cho `/sw.js`.
  - `images.formats: ["image/avif", "image/webp"]`.
  - `experimental.optimizePackageImports` cho lucide-react/framer-motion/tanstack.

**Docs root:**
- [SECURITY.md](SECURITY.md) — threat model + OWASP Top 10 map + CSP doc + reporting policy.
- [RUNBOOK.md](RUNBOOK.md) — service map + health checks + 6 incident playbook + backup/DR.
- [DEPLOYMENT.md](DEPLOYMENT.md) — env vars matrix + step-by-step deploy + pre-prod checklist (exit criteria) + rollback.

### 18c — CI + Load test
**File mới:**
- [.github/workflows/lighthouse.yml](.github/workflows/lighthouse.yml) — Lighthouse CI workflow chạy mỗi push main + PR.
- [src/web/.lighthouserc.json](src/web/.lighthouserc.json) — preset desktop, a11y ≥ 0.9 blocking, perf ≥ 0.85 warn.
- [scripts/k6/sse-smoke.js](scripts/k6/sse-smoke.js) — k6 SSE smoke 20 VUs/60s.

## 2. Quyết định kỹ thuật

- **SW zero-dep**: viết tay 80 dòng thay vì thêm `next-pwa`/`workbox` (~50KB bundle) — trade-off self-maintain để giữ bundle nhỏ; comment rõ ràng từng strategy.
- **CSP partial-tighten**: bỏ `'unsafe-eval'` từ script-src prod ngay; giữ `'unsafe-inline'` vì Next.js 14 vẫn inline hydration runtime — nonce migration cần `experimental.cspNonce` + middleware injection (refactor lớn, defer dòng riêng).
- **SW register strategy**: deferred qua `requestIdleCallback` (fallback `setTimeout 2s`) + chỉ register khi `NODE_ENV === "production"` + `isSecureContext` → không bao giờ block first paint.
- **Offline page `force-static`**: precache đơn giản; không cần SSR.
- **Icons placeholder**: README hướng dẫn generate; production deploy phải có icon thật trước khi tag `v2.0.0`.
- **Lighthouse threshold a11y 0.9 BLOCKING**: bằng setting "error" để bất kỳ regression a11y nào fail CI.
- **k6 SSE smoke** dùng bare HTTP streaming response (k6 không có native SSE) — check Content-Type + bytes received.

## 3. Test

- **UT**: kế thừa từ PHASE-17 (~55 test). Chưa thêm test mới — PHASE-18 hầu hết là config/docs.
- **Lighthouse CI**: workflow sẵn sàng, chạy khi push main.
- **k6**: smoke script sẵn sàng — cần `BASE` + `SESSION` env để run.
- **Manual gate**: bác cần verify trên web (chi tiết §5).

## 4. Bug & Improve summary

- **BugList.md**: +6 entry (Inter swap, manifest meta, CSP partial, SW review, Web Push defer PHASE-19, icons placeholder).
- **ImproveDocument.md**: +5 entry (images AVIF/WebP, Lighthouse workflow, k6 smoke, 3 docs root, nonce CSP defer).
- **ImproveSecurityDocument.md**: +8 entry (CSP connect-src, COOP/CORP/upgrade-insecure, SW cache-control, SW hard-exclude, dep audit, SSRF prevention, JWT doc).
- **ImproveCodingConventionDocument.md**: +3 entry (zero-dep SW, register strategy, viewport API migrate).

## 5. API/Schema/Data đã chốt

Không thay đổi schema/BFF endpoint trong PHASE-18.

**Env vars cần set ở prod (thêm so với PHASE-17):**
- `NODE_ENV=production`, `APP_ENV=production`
- `COOKIE_SECURE=true`
- `OIDC_REDIRECT_URIS=https://app.privatelevelup.dating/api/auth/callback`
- Đảm bảo `BACKEND_BASE_URL` + `WS_BASE_URL` set (CSP build-time đọc từ đây)

## 6. Cảnh báo cho phase sau / PHASE-19+

- **CSP nonce migration**: cần `experimental.cspNonce` + middleware inject nonce vào script tags; refactor có thể đụng `<Script>` components + 3rd-party scripts.
- **Web Push end-to-end**: SW handler có sẵn nhưng FE chưa subscribe — cần BE VAPID keys + `/api/v1/push/subscribe` endpoint + UI opt-in (Settings → Notifications).
- **PWA icons**: phải có file thật trước go-live; design ops tạo 3 file PNG từ logo nguồn.
- **`block-list-screen.tsx`, `report-flow-screen.tsx`, `use-report.ts`, `use-block-list.ts`**: `any` casts từ PHASE-17 vẫn open — cleanup PHASE-19/maintenance.
- **app-lock-screen WebAuthn**: stub — cần integration thật hoặc remove khỏi UI.
- **Git history clean**: nếu `ADMIN_SECRET_PATH` Mabimat đã từng public, dùng BFG/`git filter-repo` purge trước tag `v2.0.0`.
- **Backup script**: DEPLOYMENT.md tham chiếu mysqldump → MinIO; cần file `scripts/backup/mysql-dump.sh` thật.

## 7. Snapshot index

- Files created: 9 (manifest, sw, sw-register, offline page, icons README, .lighthouserc, lighthouse workflow, k6 script, 3 docs root, PHASE-18 report).
- Files modified: 3 (next.config.mjs, layout.tsx, BugList + 3 Improve logs).
- Tag git khuyến nghị:
  - `phase-18-done` sau khi web verify pass.
  - `v2.0.0` sau khi exit criteria DEPLOYMENT.md §4 đầy đủ + sign-off.
