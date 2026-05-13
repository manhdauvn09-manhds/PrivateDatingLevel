# PHASE-16 Report — Level 5: Reveal / Date / Commit / Partnership
**Date**: 2026-05-13 (báo cáo được dọn dẹp ngày này — phase được thực hiện trước đó, log không có timestamp gốc)
**Status**: ⚠ **Partial** — mới làm SCR-30/31 (reveal + partnership status); SCR-32/33/34/35 còn nguyên.

## 1. Scope đã làm

### File mới tạo
- [src/web/src/app/api/rooms/friend-rooms/[id]/partnership/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/partnership/route.ts) — BFF GET partnership status (**placeholder mock**).
- [src/web/src/app/api/rooms/friend-rooms/[id]/dissolve/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/dissolve/route.ts) — BFF POST dissolve partnership (**placeholder mock**).
- [src/web/src/hooks/use-partnership.ts](src/web/src/hooks/use-partnership.ts) — `usePartnership()` + `useDissolvePartnership()` (TanStack Query + ky).
- [src/web/src/components/shared/partnership-status-dialog.tsx](src/web/src/components/shared/partnership-status-dialog.tsx) — dialog trạng thái partnership (SCR-31 partial).
- [src/web/src/components/shared/dissolved-partnership-dialog.tsx](src/web/src/components/shared/dissolved-partnership-dialog.tsx) — dialog thông báo đã hủy ghép đôi.
- [src/web/src/components/shared/level-up-reveal.tsx](src/web/src/components/shared/level-up-reveal.tsx) — reveal animation L5 (SCR-30).

### File sửa
- [src/web/src/app/(app)/rooms/[roomId]/page.tsx](src/web/src/app/(app)/rooms/[roomId]/page.tsx) — wire `PartnershipStatusDialog` vào chat room, chỉ render khi level = 5.

### Module/feature hoàn thành (partial)
- ✅ SCR-30 Reveal Request — animation `level-up-reveal`.
- ⚠ SCR-31 Mutual Reveal — chỉ có dialog status, chưa có trang `/rooms/[roomId]/reveal` với gradual reveal fields.
- ❌ SCR-32 Schedule Date dialog — **chưa làm**.
- ❌ SCR-33 Commit Request dialog — **chưa làm**.
- ❌ SCR-34 Partnership Confirmed page `/partnership` — **chưa làm**.
- ❌ SCR-35 Partner Unavailable dialog — **chưa làm**.

## 2. Quyết định kỹ thuật
- BFF route partnership/dissolve tạm trả **mock data** để FE không block — backend `room-svc` chưa expose `/api/v1/rooms/{id}/partnership` + `/dissolve`. Phải swap sang `callBackend()` proxy khi BE ready.
- Toàn bộ UI/toast tiếng Việt (theo convention PHASE-04 i18n).
- Dialog dùng `Dialog` primitive (đã chuẩn ở PHASE-05), không thêm component shared mới.
- Type safety nới lỏng (`as any`) — nợ technical debt, đã log ở `ImproveCodingConventionDocument.md`.

## 3. Test
- UT: theo phase report cũ → **51/51 pass** (17 files) — KHÔNG có test mới cho 3 file PHASE-16 (partnership-status-dialog, dissolved-partnership-dialog, use-partnership). Coverage không tăng.
- IT: chưa có (BE chưa ready).
- E2E: chưa có.
- Lint: PASS (theo log cũ, chưa re-run sau phase 16).
- Typecheck: PASS (theo log cũ).
- Build: PASS — 45 routes, middleware 26.9 kB (theo log cũ).

## 4. Bug & Improve summary
- **BugList.md**: thêm 5 entry PHASE-16 (security JWT placeholder, dissolve không tự reload, thiếu UT, cast `any`, scope-gap SCR-32..35) — tất cả status `open`.
- **ImproveDocument.md**: thêm 3 entry (BE gap partnership/dissolve, scope-gap SCR-32..35, SCR docs stub).
- **ImproveSecurityDocument.md**: thêm 3 entry (A01 BAC placeholder không verify JWT, A03 zero-knowledge contract, A09 logging error nuốt).
- **ImproveCodingConventionDocument.md**: thêm 4 entry (cast `any`, BFF route không validate params, log file đặt sai chỗ — đã fix, chưa tag git phase-XX-done).

## 5. API/Schema/Data đã chốt
- **BFF endpoints (mock — cần wire thật):**
  - `GET /api/rooms/friend-rooms/[id]/partnership` → `{ status: "ok", data: { partnered: bool, partnerName: string, since: string } }`
  - `POST /api/rooms/friend-rooms/[id]/dissolve` → `{ status: "ok", dissolvedAt: ISO8601 }`
- **React Query keys:**
  - `['partnership', roomId]` — invalidate trong `useDissolvePartnership.onSuccess`.

## 6. Cảnh báo cho phase sau
- ⚠ **BLOCKER PHASE-17 (nếu cần L5 hoàn chỉnh)**: SCR-32/33/34/35 chưa làm — cần quyết định tách `phase-16b-l5-flow` hay gộp vào PHASE-17.
- ⚠ Backend `room-svc` cần bổ sung 2 endpoint partnership/dissolve thật trước khi swap mock.
- ⚠ Identity-svc cần thống nhất zero-knowledge: `revealed_nickname` (anonymized) thay vì `real_name` (vi phạm chính sách).
- ⚠ Type `PartnershipResponse` đang là `unknown` — bất kỳ phase nào dùng `usePartnership` đều phải cast → nguy cơ runtime bug.
- ⚠ **Quy trình PHASE-16 vi phạm §0.2** đã được dọn (file log đặt sai chỗ trong `src/web/`). **Áp dụng đúng quy ước cho PHASE-17 trở đi**: log vào 4 file root + `phase-reports/PHASE-XX-output.md`.

## 7. Snapshot index
- Dependency versions: không thay đổi so với PHASE-15 (Next.js 14, TanStack Query, ky, Zustand, sonner — xem `src/web/package.json`).
- Tag git: **chưa tag** `phase-16-done` (cũng chưa có tag nào cho phase 01–15 — log đã ghi nhận pending).
- Routes count (build cũ): 45 routes.
- Test files: 17 (51 tests pass).
