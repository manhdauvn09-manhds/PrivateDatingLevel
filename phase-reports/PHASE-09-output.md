# PHASE-09 Report — My Profile + Preview + Avatar Upload
**Date**: 2026-05-02
**Status**: ✅ Done

## 1. Scope đã làm

**BFF (`app/api/profile/*`)**:
- [src/web/src/app/api/profile/avatar/route.ts](../src/web/src/app/api/profile/avatar/route.ts) — POST multipart passthrough → `profile-svc /api/v1/profile/avatar`. Cap 5MB tại BFF (413 nếu vượt). Forward nguyên vẹn `content-type` + `authorization`.
- [src/web/src/app/api/profile/[userID]/route.ts](../src/web/src/app/api/profile/[userID]/route.ts) — GET passthrough cho `GET /api/v1/profile/:userID`. Validate userID regex `^[A-Za-z0-9_-]{6,64}$` chống path traversal. Exports type `PublicProfile`.
- Fix BFF `/api/profile/interests` (PHASE-08 bug): unwrap `{interests: [...]}` từ backend.

**UI (`(app)/profile/*`)**:
- [src/web/src/app/(app)/profile/me/page.tsx](../src/web/src/app/(app)/profile/me/page.tsx) — SCR-10. View + edit nickname/bio (zod, PII filter), avatar uploader, hiển thị interests/values/deal-breakers, profile completeness, nút logout.
- [src/web/src/app/(app)/profile/[id]/page.tsx](../src/web/src/app/(app)/profile/[id]/page.tsx) — SCR-12. Read-only public profile preview, fed bởi BFF.
- [src/web/src/components/shared/avatar-uploader.tsx](../src/web/src/components/shared/avatar-uploader.tsx) — file picker + preview + multipart POST + rollback nếu fail. Test: 3 cases (initial, fallback, accept attr).

**Hooks**:
- [src/web/src/hooks/use-logout.ts](../src/web/src/hooks/use-logout.ts) — wipe `useAuthStore` + `useProfileDraftStore` rồi POST `/api/auth/logout`, redirect `/sign-in`. Giải quyết TODO PHASE-08 (PII trong localStorage).

**Schema sync**: nickname `min(3).max(32)` khớp với backend (PHASE-08 sai 2..24).

## 2. Gates
| Gate | Kết quả |
|------|--------|
| `pnpm typecheck` | ✅ no errors |
| `pnpm lint` | ✅ no warnings |
| `pnpm exec vitest run` | ✅ **40/40** (11 files) — thêm `avatar-uploader.test.tsx` (3) |
| `pnpm build` | ✅ **26 routes**, middleware 26.9 kB. `/profile/me` 7.07 kB · `/profile/[id]` 4.52 kB · `/profile/setup/[step]` 6.32 kB |

## 3. Security highlights (S5)
- File size cap 5MB tại cả BFF (`MAX_BYTES`) và backend.
- MIME whitelist client-side; **backend dùng magic-byte detection làm gate cuối** (giữ nguyên implementation hiện có).
- BFF passthrough KHÔNG parse multipart → giảm risk attack surface.
- `[userID]` route regex-validate chống path traversal/SSRF.
- Logout: wipe `pld_profile_draft` + `pld_auth` localStorage TRƯỚC khi gọi backend → tránh leak PII trên máy dùng chung.
- Chi tiết → [ImproveSecurityDocument.md](../ImproveSecurityDocument.md) (4 entry mới).

## 4. Bug & Convention notes
- Bug đã fix (3 entry [BugList.md](../BugList.md)): interests response shape, nickname length range, multipart route handler pattern.
- Convention chốt (3 entry [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md)): `useLogout()` hook, multipart BFF dùng raw `fetch()` thay vì `callBackend()`.
- Doc gap pending (4 entry [ImproveDocument.md](../ImproveDocument.md)): SCR-10/12 stub, react-easy-crop chưa thêm, EXIF strip chưa hiện thực.

## 5. Files thay đổi
- **Mới**: 7 file (2 BFF route, 1 SCR-10 page, 1 SCR-12 page, 1 AvatarUploader component, 1 test, 1 useLogout hook).
- **Sửa**: `app/api/profile/interests/route.ts` (unwrap), `lib/profile/schemas.ts` (length).

## 6. Việc chưa làm (handoff PHASE-10+)
- React-easy-crop (drag-to-crop) — defer.
- EXIF strip pipeline (FE preview + BE re-strip) — backlog PHASE-18a.
- Avatar preset gallery (chọn từ catalog có sẵn thay vì upload) — chưa làm; spec đề cập optional.
- PHASE-10 sẽ làm Discovery (SCR-11 Home + SCR-13 Search/Filter).
