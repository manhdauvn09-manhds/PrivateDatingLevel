# PHASE-07 Report — Verification & Account States
**Date**: 2026-05-02
**Status**: ✅ Done

## 1. Scope đã làm

**File mới (BFF passthrough `app/api/identity/*`)**:
- [src/web/src/app/api/identity/status/route.ts](../src/web/src/app/api/identity/status/route.ts) — GET → identity-svc `/api/v1/identity/status`. Exports `IdentityStatusResponse` cho client.
- [src/web/src/app/api/identity/verify/route.ts](../src/web/src/app/api/identity/verify/route.ts) — POST → identity-svc `/api/v1/identity/verify`; trả 202.

**File mới (UI screens)**:
- [src/web/src/app/(public)/verification/page.tsx](../src/web/src/app/(public)/verification/page.tsx) — SCR-04, render theo 5 nhánh status (`pending/verified/failed/suspended/deactivated`); auto-redirect `/home` khi verified.
- [src/web/src/app/(public)/verification/reverify/page.tsx](../src/web/src/app/(public)/verification/reverify/page.tsx) — SCR-05, hiển thị due date + nút resubmit.
- [src/web/src/app/(public)/account/deactivated/page.tsx](../src/web/src/app/(public)/account/deactivated/page.tsx) — SCR-06, terminal state, chỉ cho phép logout.

**File mới (hooks/tests)**:
- [src/web/src/hooks/use-identity-status.ts](../src/web/src/hooks/use-identity-status.ts) — TanStack Query wrapper + pure helper `isReverificationDue()`.
- [src/web/src/hooks/use-identity-status.test.ts](../src/web/src/hooks/use-identity-status.test.ts) — 3 tests cho `isReverificationDue`.
- 2 tests mới trong [src/web/src/lib/auth/decide-redirect.test.ts](../src/web/src/lib/auth/decide-redirect.test.ts) — state-neutral paths.

**File sửa**:
- [src/web/src/lib/auth/decide-redirect.ts](../src/web/src/lib/auth/decide-redirect.ts) — thêm `STATE_NEUTRAL_PATHS` cho phép `pending` user vào `/verification/reverify`.
- [src/web/src/app/(app)/home/page.tsx](../src/web/src/app/(app)/home/page.tsx) — gắn reverify guard (auto-push `/verification/reverify` khi due).
- [src/web/src/i18n/messages/{vi,en}.json](../src/web/src/i18n/messages/) — thêm namespace `verification.*` (5 status × title/description + reverify + actions + contactSupport).

## 2. Quyết định kỹ thuật

- **Layout group**: 3 màn state (verification/reverify/deactivated) đặt trong `(public)/` shell (centred card) thay vì `(app)/` shell. Trade-off: dù cần auth, nhưng UI không phù hợp với sidebar/topbar nghiệp vụ; middleware vẫn chặn unauth từ trước.
- **State-neutral paths**: `decideRedirect()` cho phép `pending` user vào `/verification/reverify` (giải bug user pending muốn resubmit). `deactivated` vẫn cứng — chỉ `/account/deactivated`.
- **Reverify guard**: chỉ chạy ở `/home` qua `useIdentityStatus()` + `isReverificationDue()`. Không enforce trong middleware vì `pld_status` cookie không có due date — phải fetch backend.
- **`pld_status` tampering** (đã note PHASE-06): backend là gate cuối; nếu user fake `pld_status=verified` mà DB nói `deactivated`, mọi API call sẽ 401/403 → BFF refresh fail → wipe cookie → kick về `/sign-in`.
- **2 BFF passthrough** mới chỉ 1-screen handler theo pattern PHASE-06; không tách macro vì mới có 4 passthrough tổng cộng (auth me + identity status + identity verify + … future).
- **`pld_status` không update tự động** khi backend chuyển pending→verified. SCR-04 polling thủ công (refetch button) hoặc auto-redirect khi useQuery refetch trên focus. PHASE-12 (notifications SSE) sẽ push event để invalidate query.

## 3. Gates

| Gate                | Kết quả  | Note |
|---------------------|----------|------|
| Typecheck (tsc)     | ✅ pass  | 0 errors |
| Lint (next lint)    | ✅ pass  | 0 warnings |
| Unit tests (vitest) | ✅ 30/30 | +5 tests (state-neutral ×2, reverify-due ×3) |
| Build (next build)  | ✅ pass  | 17 routes (8 BFF + 8 pages); middleware bundle 26.8 kB |
| Security (S5)       | ✅ done  | 2 entry mới (deactivated isolation, reverify spam mitigation) |
| Convention (S6)     | ✅ done  | 2 entry mới (BFF passthrough boilerplate accepted, reverify-due tách pure fn) |
| IT identity-svc     | ⚠ skip   | Defer khi backend Go chạy CI (PHASE-18a). |

## 4. Bug đã log

2 entry PHASE-07 trong [BugList.md](../BugList.md):
- Middleware ép `pending` user khắp mọi route → khoá `/verification/reverify` (fixed bằng STATE_NEUTRAL_PATHS).
- Convention: trang verification đặt dưới `(public)/` group dù cần auth (accepted, middleware chặn).

## 5. Doc liên-phase

- `IdentityStatusResponse` interface ở [route.ts](../src/web/src/app/api/identity/status/route.ts) là source-of-truth tạm. PHASE-18a sẽ sync vào openapi.yaml + regen `api.d.ts`.
- `STATE_NEUTRAL_PATHS` cần update khi PHASE thêm route state-related (e.g., `/account/contact-support`).
- Reverify guard hiện chỉ ở `/home`. PHASE-08 (Profile Setup) cần thêm guard ở `/profile/setup/*` hoặc đẩy logic lên `(app)/layout.tsx`.

## 6. Pending / theo dõi

- IT real backend: simulate verification success → redirect /home (defer PHASE-18a CI).
- Auto-update `pld_status` khi backend chuyển pending→verified — PHASE-12 SSE event sẽ invalidate query + reload `/api/auth/me`.
- WEB_FRONTEND_DESIGN.md §6 chưa cập nhật cookie set + state-redirect rules — defer khi PHASE-09 (Profile) ổn.
- SCR-04/05/06 docs vẫn là stub; backfill ở PHASE-18b cleanup.

## 7. Câu hỏi cho user

OK PHASE-08 (Profile Setup Wizard — SCR-07/08/09 + 3-step form + draft save)?
