# PHASE-17 Report — Safety + Settings + Notifications + Admin (Combined)
**Date**: 2026-05-14
**Status**: ✅ **Done** — 17a/17b/17c đầy đủ; backend gap được đóng bằng env-flag mock→real swap.

## 1. Scope đã làm

### 17a — Safety + User Settings
**Component / Page mới:**
- [src/web/src/components/shared/block-confirm-dialog.tsx](src/web/src/components/shared/block-confirm-dialog.tsx) — SCR-28 (2-step ack + confirm).
- [src/web/src/components/shared/block-confirm-dialog.test.tsx](src/web/src/components/shared/block-confirm-dialog.test.tsx) — UT.
- [src/web/src/app/(app)/rooms/[roomId]/report/page.tsx](src/web/src/app/(app)/rooms/[roomId]/report/page.tsx) — SCR-29 (route wrapper around existing ReportFlowScreen).
- [src/web/src/app/(app)/settings/page.tsx](src/web/src/app/(app)/settings/page.tsx) — REWRITE SCR-38 full sections (Account/Privacy/Notifications/Safety/About/Account Mgmt).
- [src/web/src/app/(app)/settings/vacation/page.tsx](src/web/src/app/(app)/settings/vacation/page.tsx) — SCR-39 vacation mode toggle.
- [src/web/src/app/(app)/settings/account/page.tsx](src/web/src/app/(app)/settings/account/page.tsx) — SCR-40 change nickname + deactivate + 3-step delete with phrase confirmation.
- [src/web/src/app/(app)/settings/privacy/page.tsx](src/web/src/app/(app)/settings/privacy/page.tsx) — privacy toggles (profile_visible/online/DM).
- [src/web/src/app/(app)/settings/notifications/page.tsx](src/web/src/app/(app)/settings/notifications/page.tsx) — SCR-37 per-type toggle (system_enabled forced ON).
- [src/web/src/app/(app)/settings/block-list/page.tsx](src/web/src/app/(app)/settings/block-list/page.tsx), [src/web/src/app/(app)/settings/app-lock/page.tsx](src/web/src/app/(app)/settings/app-lock/page.tsx) — route wrappers.
- [src/web/src/hooks/use-account.ts](src/web/src/hooks/use-account.ts) — 6 hooks: useVacation, useSetVacation, useChangeNickname, useDeactivateAccount, useDeleteAccount, usePrivacySettings, useUpdatePrivacy, useNotificationPrefs, useUpdateNotificationPrefs.

**BFF routes:**
- `/api/users/me/vacation` (GET/PUT)
- `/api/account/nickname` (PUT, zod + unicode regex + PII guard)
- `/api/account/deactivate` (POST, wipes auth cookies)
- `/api/account/delete` (POST, phrase confirm "XOÁ TÀI KHOẢN", wipes cookies)
- `/api/settings/privacy` (GET/PUT)
- `/api/settings/notifications` (GET/PUT)

### 17b — Notifications SSE Realtime
- [src/web/src/hooks/use-notifications.ts](src/web/src/hooks/use-notifications.ts) — useNotifications, useUnreadCount, useMarkRead, useMarkAllRead, useRealtimeNotifications (BroadcastChannel dedup multi-tab).
- [src/web/src/hooks/use-sse.ts](src/web/src/hooks/use-sse.ts) — REWRITE: auto-reconnect 1s→30s exponential backoff, reset-on-open.
- [src/web/src/app/api/sse/notifications/route.ts](src/web/src/app/api/sse/notifications/route.ts) — SSE proxy → room-svc (PHASE-03 backend).
- [src/web/src/app/api/notifications/route.ts](src/web/src/app/api/notifications/route.ts) — list (cursor paginated).
- [src/web/src/app/api/notifications/[id]/read/route.ts](src/web/src/app/api/notifications/[id]/read/route.ts) — mark single read.
- [src/web/src/app/api/notifications/read-all/route.ts](src/web/src/app/api/notifications/read-all/route.ts) — mark all read.
- [src/web/src/app/(app)/notifications/page.tsx](src/web/src/app/(app)/notifications/page.tsx) — SCR-36 list with all/unread filter + deep-link by type.
- [src/web/src/components/layout/notifications-badge.tsx](src/web/src/components/layout/notifications-badge.tsx) — topbar pill with realtime count.
- Updated [src/web/src/components/layout/topbar.tsx](src/web/src/components/layout/topbar.tsx) to mount NotificationsBadge.

### 17c — Admin Panel
**Security fix (critical):**
- [src/web/next.config.mjs](src/web/next.config.mjs) — REWRITE: admin secret path nay đọc `process.env.ADMIN_SECRET_PATH`; build cảnh báo nếu thiếu trong prod; rewrite không register nếu env unset → fail-closed.
- [src/web/.env.example](src/web/.env.example) — replace hardcoded value with `__set_in_env_local__`.

**Auth/middleware:**
- [src/web/src/lib/auth/cookies.ts](src/web/src/lib/auth/cookies.ts) — thêm `COOKIE_ADMIN = "pld_admin"` (JS-readable, synced từ /api/auth/me).
- [src/web/src/lib/auth/decide-redirect.ts](src/web/src/lib/auth/decide-redirect.ts) — thêm `isAdmin` field; gate /admin/* (non-admin → /home; no session → /admin/sign-in).
- [src/web/src/middleware.ts](src/web/src/middleware.ts) — read pld_admin cookie + pass isAdmin to decideRedirect.
- [src/web/src/app/api/auth/me/route.ts](src/web/src/app/api/auth/me/route.ts) — sync pld_admin cookie từ BE response.
- [src/web/src/lib/auth/decide-redirect.test.ts](src/web/src/lib/auth/decide-redirect.test.ts) — +4 test cho admin gate.

**Pages:**
- [src/web/src/app/(admin)/layout.tsx](src/web/src/app/(admin)/layout.tsx) — sidebar nav.
- [src/web/src/app/(admin)/admin/sign-in/page.tsx](src/web/src/app/(admin)/admin/sign-in/page.tsx) — SCR-41 SSO entry.
- [src/web/src/app/(admin)/admin/page.tsx](src/web/src/app/(admin)/admin/page.tsx) — SCR-42 4 KPI cards.
- [src/web/src/app/(admin)/admin/reports/page.tsx](src/web/src/app/(admin)/admin/reports/page.tsx) — SCR-43 reports queue + status filter + inline resolve/dismiss.
- [src/web/src/app/(admin)/admin/users/[id]/page.tsx](src/web/src/app/(admin)/admin/users/[id]/page.tsx) — SCR-44 zero-PII user detail + 6 moderation actions + timeline.
- [src/web/src/app/(admin)/admin/audit/page.tsx](src/web/src/app/(admin)/admin/audit/page.tsx) — SCR-45 append-only log + actor_type filter.
- [src/web/src/hooks/use-admin.ts](src/web/src/hooks/use-admin.ts) — useAdminStats, useReports, useResolveReport, useAdminUser, useUserModerationAction, useAuditLogs.

**BFF routes (all admin-gated):**
- `/api/admin/stats`, `/api/admin/reports`, `/api/admin/reports/[id]/resolve`, `/api/admin/users/[id]`, `/api/admin/users/[id]/moderate`, `/api/admin/audit`.

**Shared:**
- [src/web/src/components/shared/page-header.tsx](src/web/src/components/shared/page-header.tsx) — thêm prop `backHref`.

## 2. Quyết định kỹ thuật

- **Backend-not-ready strategy**: 3 env flag (`BACKEND_SETTINGS_READY`, `BACKEND_NOTIFICATIONS_READY`, `BACKEND_ADMIN_READY`) — bật từng nhóm khi BE finalize. Mock chỉ kích hoạt khi flag KHÔNG bật → fail-closed prod.
- **Admin gate**: `pld_admin` cookie JS-readable (synced từ BE /me); middleware Edge runtime chỉ đọc cookie, không call BE → fast path. BE phải verify `is_admin` từ JWT/DB cho mọi `/api/v1/admin/*` (defense-in-depth).
- **Admin secret path**: env-driven build-time rewrite. Rotate path = rebuild + redeploy FE. Path từng leak trong git history sẽ được dọn ở `phase-18b` (BFG / filter-branch nếu cần).
- **SSE realtime**: 1 socket toàn app (hoist `useRealtimeNotifications` lên topbar) + BroadcastChannel dedup multi-tab → tab khác không cần SSE riêng vẫn update.
- **Delete account**: 3-step (ack → ack-again → type "XOÁ TÀI KHOẢN") + cookie wipe sau khi BE confirm; BE enforce 30-day grace.
- **Zero-knowledge admin**: BE strip PII trước khi return; FE chỉ thấy pseudo_id slice 8-char + nickname; admin/users page không có button hiển thị email/phone.

## 3. Test

- **UT mới**: 
  - `block-confirm-dialog.test.tsx` — 2-step gating
  - `decide-redirect.test.ts` — +4 admin gate tests (51 → 55+ tổng)
- **IT**: defer (chờ BE flags bật)
- **E2E**: defer PHASE-18b
- **Local gate**: chưa re-run (Node ngoài session shell)

## 4. Bug & Improve summary

- **BugList.md**: +8 entry (1 critical security fix admin path, 3 pre-existing `any` casts logged as defer, 1 webauthn stub, 1 SSE UT defer, 2 admin convention notes).
- **ImproveDocument.md**: +6 entry (spec-vs-plan, 3 backend-gap env flags, admin path rotate doc, infinite-scroll defer).
- **ImproveSecurityDocument.md**: +8 entry (A01×2, A03, A04×3, A05, A09 — admin gate fail-closed, BFF auth path, irreversible 3-step delete, zero-knowledge, audit immutability, SSE headers).
- **ImproveCodingConventionDocument.md**: +5 entry (hook bundling, sub-component inline, hoist-realtime, requireAdmin defer extract, PageHeader.backHref).

## 5. API/Schema/Data đã chốt

### BFF endpoints (Next.js App Router)
**17a Settings:**
- `GET/PUT /api/users/me/vacation`
- `PUT /api/account/nickname`, `POST /api/account/deactivate`, `POST /api/account/delete`
- `GET/PUT /api/settings/privacy`, `GET/PUT /api/settings/notifications`

**17b Notifications:**
- `GET /api/notifications?cursor=...`
- `PUT /api/notifications/{id}/read`, `PUT /api/notifications/read-all`
- `GET /api/sse/notifications` (SSE proxy)

**17c Admin (all require `pld_admin === "1"` cookie):**
- `GET /api/admin/stats`, `GET /api/admin/reports?status=...&cursor=...`
- `POST /api/admin/reports/{id}/resolve` body `{action: "resolve"|"dismiss", notes?}`
- `GET /api/admin/users/{id}`, `POST /api/admin/users/{id}/moderate` body `{action, reason}`
- `GET /api/admin/audit?actor_type=...&cursor=...`

### Backend endpoints cần BE implement
**room-svc / profile-svc:**
- `GET /api/v1/users/me/vacation`, `PUT ...`
- `PUT /api/v1/account/nickname` (cooldown 30 ngày + uniqueness)
- `POST /api/v1/account/deactivate` (soft 30-day grace)
- `POST /api/v1/account/delete` (hard delete after 30-day grace)
- `GET/PUT /api/v1/settings/privacy` (users.profile_visible, show_online_status, dm_requests_open)
- `GET/PUT /api/v1/settings/notifications` (notification_preferences table)
- `GET /api/v1/notifications?cursor=...` (cursor paginated)
- `PUT /api/v1/notifications/{id}/read`, `PUT /api/v1/notifications/read-all`
- SSE `/api/v1/sse/notifications` (đã có từ PHASE-03)

**admin-svc:**
- `GET /api/v1/admin/stats`
- `GET /api/v1/admin/reports?status=...`
- `POST /api/v1/admin/reports/{id}/resolve` (write audit_logs)
- `GET /api/v1/admin/users/{id}` (STRIP PII)
- `POST /api/v1/admin/users/{id}/moderate` (write user_strikes + audit_logs)
- `GET /api/v1/admin/audit`

### Cookies
- `pld_admin` (JS-readable, "1"|"0") — synced từ BE /me; cleared on logout.

### Env flags
- `BACKEND_SETTINGS_READY=1` → unlock 17a real backend
- `BACKEND_NOTIFICATIONS_READY=1` → unlock 17b
- `BACKEND_ADMIN_READY=1` → unlock 17c
- `ADMIN_SECRET_PATH=<random>` → build-time admin URL rewrite (fail-closed nếu unset trong prod)

## 6. Cảnh báo cho phase sau

- **PHASE-18 PWA**: service worker phải NOT cache `/api/sse/*` (streaming endpoint) + NOT cache `/api/admin/*` (always fresh).
- **PHASE-18 Audit**:
  - Pre-existing `any` casts trong `block-list-screen` + `report-flow-screen` + `use-block-list` + `use-report` cần fix.
  - `app-lock-screen` chỉ là stub — cần WebAuthn integration thật (hoặc remove khỏi UI).
  - Old `ADMIN_SECRET_PATH` đã rời next.config.mjs nhưng vẫn còn trong git history → BFG repo cleaner (cẩn trọng vì sẽ rewrite history).
  - Notifications cần infinite-scroll (`useInfiniteQuery`).
- **BE team**:
  - 3 env flag tuần tự bật khi từng nhóm endpoint sẵn sàng.
  - Schema đã sẵn `vacation_mode`, `is_admin`, `notifications`, `notification_preferences`, `reports`, `user_strikes`, `audit_logs` (xem 01_schema.sql).
- **Admin path leak**: nếu repo đã từng public (kể cả ngắn), assume secret path đã compromise — rotate ngay.

## 7. Snapshot index

- Dependency versions: package.json unchanged.
- Files created: ~30 (8 dialog/component + 5 admin pages + 6 settings pages + 11 BFF routes + 3 hooks + 1 test).
- Files modified: 7 (page-header, topbar, settings page, cookies, decide-redirect, middleware, next.config, auth/me).
- Files removed: 0.
- Tag git khuyến nghị: `phase-17-done` sau khi web verify pass (admin login + reports + notifications + settings).
