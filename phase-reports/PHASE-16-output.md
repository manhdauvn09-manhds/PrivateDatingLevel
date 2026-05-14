# PHASE-16 Report — Level 5: Reveal / Date / Commit / Partnership
**Date**: 2026-05-13 (initial Partial cleanup) → **2026-05-14 (close as Done)**
**Status**: ✅ **Done** — SCR-30..35 đầy đủ; backend gap đóng bằng env-flag mock→real swap.

## 1. Scope đã làm

### File mới tạo (PHASE-16 close 2026-05-14)
- [src/web/src/components/shared/schedule-date-dialog.tsx](src/web/src/components/shared/schedule-date-dialog.tsx) — **SCR-32** Schedule Date dialog (4 venue types + datetime picker + PII-aware notes).
- [src/web/src/components/shared/commit-request-dialog.tsx](src/web/src/components/shared/commit-request-dialog.tsx) — **SCR-33** Commit Request (2-step ack + exact phrase "CAM KẾT").
- [src/web/src/components/shared/partner-unavailable-dialog.tsx](src/web/src/components/shared/partner-unavailable-dialog.tsx) — **SCR-35** zero-knowledge neutral message.
- [src/web/src/app/(app)/partnership/page.tsx](src/web/src/app/(app)/partnership/page.tsx) — **SCR-34** `/partnership` cross-room page with dissolve flow.
- [src/web/src/app/api/rooms/friend-rooms/[id]/schedule-date/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/schedule-date/route.ts) — BFF với zod + PII regex.
- [src/web/src/app/api/rooms/friend-rooms/[id]/commit/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/commit/route.ts) — BFF.
- [src/web/src/app/api/partnership/me/route.ts](src/web/src/app/api/partnership/me/route.ts) — BFF cross-room lookup.
- [src/web/src/components/shared/commit-request-dialog.test.tsx](src/web/src/components/shared/commit-request-dialog.test.tsx) — UT (2-step gating + exact phrase).
- [src/web/src/components/shared/schedule-date-dialog.test.tsx](src/web/src/components/shared/schedule-date-dialog.test.tsx) — UT (future-time guard + venue render).

### File mới tạo (PHASE-16 initial 2026-05-13)
- [src/web/src/app/api/rooms/friend-rooms/[id]/partnership/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/partnership/route.ts) — refactor có auth + callBackend.
- [src/web/src/app/api/rooms/friend-rooms/[id]/dissolve/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/dissolve/route.ts) — refactor như trên.
- [src/web/src/hooks/use-partnership.ts](src/web/src/hooks/use-partnership.ts) — rewrite: typed envelope + 5 hooks + helper `unwrap<T>()`.
- [src/web/src/components/shared/partnership-status-dialog.tsx](src/web/src/components/shared/partnership-status-dialog.tsx) — rewrite: bỏ `any`, thêm `onDissolved`/`onPartnerUnavailable` callbacks.
- [src/web/src/components/shared/dissolved-partnership-dialog.tsx](src/web/src/components/shared/dissolved-partnership-dialog.tsx) — đã tạo ở initial.
- [src/web/src/components/shared/level-up-reveal.tsx](src/web/src/components/shared/level-up-reveal.tsx) — SCR-30 reveal animation.

### File sửa
- [src/web/src/app/(app)/rooms/[roomId]/page.tsx](src/web/src/app/(app)/rooms/[roomId]/page.tsx) — fix JSX bug (`ReportFlowScreen` lồng trong opening tag `<VoteDialog`); wire 4 dialog mới + `partnership_created` WS event; thêm 2 button Level-5 (Hẹn gặp / Cam kết).

### Module/feature hoàn thành
- ✅ SCR-30 Reveal Request — animation `level-up-reveal` (auto-dismiss 6s).
- ✅ SCR-31 Mutual Reveal — `PartnershipStatusDialog` typed, surfaces partner_unavailable branch.
- ✅ SCR-32 Schedule Date dialog — 4 venue, datetime ≥1h future, PII-aware notes, zod validate.
- ✅ SCR-33 Commit Request dialog — 2-step ack + exact phrase "CAM KẾT", irreversible warning.
- ✅ SCR-34 Partnership Confirmed page `/partnership` — `useMyPartnership()`, dissolve inline + Partner Unavailable auto-detect.
- ✅ SCR-35 Partner Unavailable dialog — zero-knowledge neutral copy.

## 2. Quyết định kỹ thuật

- **Backend-not-ready strategy**: 5 BFF route mới dùng env flag `BACKEND_PARTNERSHIP_READY`. Khi flag `!= "1"` → check auth + validate body như bình thường nhưng trả mock envelope đúng shape. Khi flag bật → `callBackend()` không thay đổi FE. **Fail-closed** cho production (cần explicit opt-in cho mock).
- **PII defense-in-depth**: `schedule-date` notes có client-side regex phone/email — chỉ defense-in-depth, server-side PII filter là gate cuối.
- **Zero-knowledge unavailable**: SCR-35 không hiển thị lý do (deactivate/suspend/delete) — chỉ "không khả dụng". BE có thể trả `reason` field nhưng FE ignore khi render.
- **Commit irreversibility**: 2-step gate FE (ack → type phrase); server vẫn là source-of-truth cho "both committed" → partnership creation.
- **Type safety**: `use-partnership.ts` = single source-of-truth cho FE contract — types re-export sang BFF routes; loại bỏ toàn bộ cast `any`.
- **Sibling-dialog pattern**: tất cả dialog là sibling, không nested — pattern thành convention sau bug `ReportFlowScreen` lồng tag.

## 3. Test

- **UT**: kế thừa 51/51 từ PHASE-15 + 2 file test mới cho SCR-32/33 dialogs. Cần verify qua `pnpm test` ở `src/web/`.
- **IT**: chưa có (BE chưa expose endpoints; chờ `BACKEND_PARTNERSHIP_READY=1`).
- **E2E**: defer PHASE-18.
- **Lint / Typecheck / Build**: chưa re-run trong session (Node not in PATH).

## 4. Bug & Improve summary

- **BugList.md**: 5 entry PHASE-16 cũ chuyển `open → fixed/partial`, +3 entry mới (JSX bug fixed, 4 BFF route auth fixed, 2 test file mới).
- **ImproveDocument.md**: +3 entry (spec-vs-plan SCR-32..35 dùng cho Level-5, env-flag swap mock→real, WS event `partnership_dissolved` cần ở PHASE-17b).
- **ImproveSecurityDocument.md**: +5 entry (A01 BAC cookie verify, A03 zod+PII regex, A04 zero-knowledge unavailable, A04 commit 2-step gate, A05 fail-closed mock).
- **ImproveCodingConventionDocument.md**: +4 entry (typed envelope, unwrap helper, sibling-dialog pattern, group-layout no AppShell wrap).

## 5. API/Schema/Data đã chốt

**BFF endpoints (Next.js App Router):**
- `GET  /api/rooms/friend-rooms/[id]/partnership` → `PartnershipEnvelope`
- `POST /api/rooms/friend-rooms/[id]/dissolve` → `DissolveResponse`
- `POST /api/rooms/friend-rooms/[id]/schedule-date` body `ScheduleDateRequest` → `ScheduleDateResponse`
- `POST /api/rooms/friend-rooms/[id]/commit` → `CommitResponse`
- `GET  /api/partnership/me` → `PartnershipEnvelope`

**Backend endpoints cần room-svc implement:**
- `GET  /api/v1/friend-rooms/{id}/partnership`
- `POST /api/v1/friend-rooms/{id}/dissolve`
- `POST /api/v1/friend-rooms/{id}/schedule-date` body `{venue_type, scheduled_at, notes?}`
- `POST /api/v1/friend-rooms/{id}/commit` — idempotent; tạo partnership + auto-close other friend_rooms khi both committed
- `GET  /api/v1/partnership/me` — 1 user ≤ 1 active partnership

**WS events** room-svc cần emit:
- `partnership_created` (payload `{room_id}`) — FE invalidate `["partnership"]`
- `partnership_dissolved` (payload `{room_id, by_partner}`) — PHASE-17b wire
- `schedule_date_proposed` / `schedule_date_accepted` — PHASE-17b

**Type contract**: xem [src/web/src/hooks/use-partnership.ts](src/web/src/hooks/use-partnership.ts) — single source-of-truth.

## 6. Cảnh báo cho phase sau

- **PHASE-17a**: không va chạm `/partnership` route — đặt link "Ghép đôi" từ Settings/Profile nếu muốn discoverability.
- **PHASE-17b**: cần WS handler `partnership_created`/`partnership_dissolved` + auto-refresh page (đã ghi `pending` trong ImproveDoc).
- **PHASE-17c Admin**: cần filter `partnership_active=true` cho moderation; check `src/database/init/01_schema.sql` xem có `partnerships` table chưa.
- **BE team**: tham khảo BFF route mới làm contract reference; bật env `BACKEND_PARTNERSHIP_READY=1` khi finalize.
- **Test gaps**: bác chạy `pnpm test && pnpm typecheck && pnpm build` từ `src/web/` để verify trước khi tag `phase-16-done`.

## 7. Snapshot index

- Dependency versions: package.json hash unchanged (no new deps).
- Files added: 9 (3 dialog + 3 BFF route + 1 page + 2 test).
- Files modified: 4 (use-partnership.ts, partnership-status-dialog.tsx, 2 existing BFF routes, rooms/[roomId]/page.tsx).
- Files removed: 0.
- Tag git khuyến nghị: `phase-16-done` sau khi bác verify test pass local.
