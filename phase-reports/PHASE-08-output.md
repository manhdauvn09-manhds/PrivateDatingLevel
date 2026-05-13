# PHASE-08 Report — Profile Setup Wizard
**Date**: 2026-05-02
**Status**: ✅ Done

## 1. Scope đã làm

**Schemas + helpers**:
- [src/web/src/lib/profile/pii.ts](../src/web/src/lib/profile/pii.ts) — regex pre-filter `detectPii()` / `containsPii()` cho phone/email/url. Test: 4 cases.
- [src/web/src/lib/profile/schemas.ts](../src/web/src/lib/profile/schemas.ts) — zod schemas `step1Schema/step2Schema/step3Schema` + enums `GENDER_OPTIONS`, `AGE_BUCKETS`, `GOALS`, `LOOKING_FOR_GENDERS`. Type `ProfileDraft`.
- [src/web/src/stores/profile-draft-store.ts](../src/web/src/stores/profile-draft-store.ts) — Zustand `persist` (key `pld_profile_draft`); per-step setters merge partial; `reset()`. Test: 2 cases.

**BFF passthroughs (`app/api/profile/*`)**:
- [src/web/src/app/api/profile/me/route.ts](../src/web/src/app/api/profile/me/route.ts) — GET + PUT → profile-svc `/api/v1/profile/me`. Exports `ProfileResponse`.
- [src/web/src/app/api/profile/interests/route.ts](../src/web/src/app/api/profile/interests/route.ts) — GET catalog + PUT user selection.
- [src/web/src/app/api/profile/preferences/route.ts](../src/web/src/app/api/profile/preferences/route.ts) — PUT preferences (looking_for + values + deal_breakers).
- [src/web/src/lib/auth/backend.ts](../src/web/src/lib/auth/backend.ts) — mở rộng method union để hỗ trợ `PUT`.

**Wizard UI (`app/(app)/profile/setup/[step]`)**:
- [page.tsx](../src/web/src/app/(app)/profile/setup/[step]/page.tsx) — 1 dynamic route, render Stepper + step component theo param. Verify status guard.
- [_steps/step1-basic.tsx](../src/web/src/app/(app)/profile/setup/[step]/_steps/step1-basic.tsx) — SCR-07. Nickname (PII filter, regex `^[\p{L}\p{N}_\-. ]+$`), gender (disabled khi `gender_locked` từ HR), age bucket, goal, bio.
- [_steps/step2-interests.tsx](../src/web/src/app/(app)/profile/setup/[step]/_steps/step2-interests.tsx) — SCR-08. Multi-select chips 3..10 group theo category, lấy từ `/api/profile/interests`.
- [_steps/step3-preferences.tsx](../src/web/src/app/(app)/profile/setup/[step]/_steps/step3-preferences.tsx) — SCR-09. Looking-for + age range + values + deal-breakers; commit cả 3 step → backend → reset draft → `/home`.

**Hook**:
- [src/web/src/hooks/use-profile.ts](../src/web/src/hooks/use-profile.ts) — TanStack Query cho `/api/profile/me` (staleTime 30s).

**Middleware**:
- [src/web/src/lib/auth/decide-redirect.ts](../src/web/src/lib/auth/decide-redirect.ts) — bổ sung rule: `status === "new"` & path không bắt đầu `/profile/setup` & không thuộc state-neutral & không public → force `/profile/setup/1`. +1 unit test.

## 2. Gates
| Gate | Kết quả |
|------|--------|
| `pnpm typecheck` | ✅ no errors |
| `pnpm lint` | ✅ no warnings |
| `pnpm exec vitest run` | ✅ 37/37 (10 files) — thêm `pii.test.ts` (4) + `profile-draft-store.test.ts` (2) + `decide-redirect.test.ts` từ 10 → 11 |
| `pnpm build` | ✅ 23 routes, middleware 26.9 kB; `/profile/setup/[step]` = 35.8 kB |

## 3. Security highlights (S5)
- PII pre-filter regex (phone/email/url) trên nickname & bio; backend vẫn là gate cuối cùng.
- `gender_locked` → UI disable Select; backend giữ rule cuối.
- Draft store có `reset()` được gọi sau khi commit thành công; PHASE-09 sẽ thêm cleanup khi logout.
- Middleware: `new` user bị khóa trong wizard, không thể vào `/home`/`/playground`.
- Toàn bộ chi tiết → [ImproveSecurityDocument.md](../ImproveSecurityDocument.md) (3 entry mới).

## 4. Bug & Convention notes
- Bug đã fix: `callBackend` thiếu PUT, middleware thiếu enforcement cho `new` user, Zustand selector trả object → infinite re-render. Xem [BugList.md](../BugList.md) (3 entry mới).
- Convention chốt: dynamic `[step]` thay vì 3 page riêng; co-locate `_steps/`; centralize zod schemas; Zustand persist key namespacing `pld_*`. Xem [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md) (3 entry mới).
- Doc gap pending (defer): SCR-07/08/09 stub; openapi profile-svc; taxonomy values/deal-breakers. Xem [ImproveDocument.md](../ImproveDocument.md) (3 entry mới).

## 5. Files thay đổi
- **Mới**: 11 file (3 BFF route, 3 step component, 1 wizard page, 1 hook, 1 store, 1 schemas, 1 pii) + 2 test file.
- **Sửa**: `lib/auth/backend.ts` (PUT), `lib/auth/decide-redirect.ts` (rule new), `decide-redirect.test.ts` (+1).

## 6. Việc chưa làm (handoff PHASE-09+)
- SCR-09 vẫn cho phép user nhập tự do `values/deal_breakers`; PHASE-09/10 nên thay bằng chip taxonomy chuẩn từ backend.
- PHASE-09 sẽ làm My Profile + Preview + Avatar Upload — sẽ cần ép `useProfileDraftStore.reset()` khi logout.
- Cleanup `pld_profile_draft` khỏi localStorage khi `/api/auth/logout` (TODO PHASE-09 hoặc PHASE-18b).
