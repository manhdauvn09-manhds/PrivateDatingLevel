# PHASE-10 Report — Discovery: Suggestions + Search/Filter
**Date**: 2026-05-02
**Status**: ✅ Done

## 1. Scope đã làm

**BFF (`app/api/matching/*`)**:
- [src/web/src/app/api/matching/suggestions/route.ts](../src/web/src/app/api/matching/suggestions/route.ts) — GET passthrough → `matching-svc /api/v1/suggestions` với query whitelist (`gender`, `age_min`, `age_max`, `limit`, `offset`). Exports types `SuggestionCard`, `SuggestionsResponse`.
- [src/web/src/app/api/matching/suggestions/refresh/route.ts](../src/web/src/app/api/matching/suggestions/refresh/route.ts) — POST → invalidate Redis cache + recompute scores.
- [src/web/src/app/api/matching/interactions/[action]/route.ts](../src/web/src/app/api/matching/interactions/[action]/route.ts) — POST `like/skip/dismiss` (action whitelist + body validation).

**Hooks**:
- [src/web/src/hooks/use-suggestions.ts](../src/web/src/hooks/use-suggestions.ts) — `useSuggestions()` + `useInteract()` (optimistic remove + rollback) + `useRefreshSuggestions()`. Query key chuẩn `["matching", "suggestions", filterParams]`.

**State**:
- [src/web/src/stores/discovery-filter-store.ts](../src/web/src/stores/discovery-filter-store.ts) — Zustand persist `pld_discovery_filter`; helper `toQueryParams()`. Test: 1 case.

**UI**:
- [src/web/src/components/shared/swipe-deck.tsx](../src/web/src/components/shared/swipe-deck.tsx) — Framer-motion deck (drag-x, threshold 120px, rotate transform, like/skip overlays, peek-stack 3 cards, exitX animation, Like/Skip buttons fallback).
- [src/web/src/components/shared/filter-dialog.tsx](../src/web/src/components/shared/filter-dialog.tsx) — SCR-13. Dialog fallback (no Sheet/Drawer yet); draft vs applied state; reset/apply.
- [src/web/src/app/(app)/home/page.tsx](../src/web/src/app/(app)/home/page.tsx) — SCR-11. Wired filter + refresh + reverify guard + empty/error states + tap → /profile/[id].

## 2. Gates
| Gate | Kết quả |
|------|--------|
| `pnpm typecheck` | ✅ no errors (sau fix template literal type cho `path`) |
| `pnpm lint` | ✅ no warnings |
| `pnpm exec vitest run` | ✅ **41/41** (12 files) — thêm `discovery-filter-store.test.ts` (1) |
| `pnpm build` | ✅ **29 routes**, middleware 26.9 kB. `/home` 49.1 kB (framer-motion bundled) |

## 3. Security highlights (S5)
- BFF query whitelist: chỉ forward `{gender, age_min, age_max, limit, offset}` ≤ 64 ký tự — chặn parameter pollution.
- BFF action whitelist: `{like, skip, dismiss}` only.
- React Query optimistic mutation có rollback (snapshot) khi server lỗi.
- Chi tiết → [ImproveSecurityDocument.md](../ImproveSecurityDocument.md) (3 entry mới).

## 4. Bug & Convention notes
- 1 bug fixed (typecheck `path` template type) → [BugList.md](../BugList.md).
- 2 convention chốt: query-key chuẩn `["matching","suggestions",params]` + tách `draft` vs `applied` filter → [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md).
- 3 doc gap pending: SCR-11/13 stub, Sheet/Drawer chưa add, pull-to-refresh defer → [ImproveDocument.md](../ImproveDocument.md).

## 5. Files thay đổi
- **Mới**: 8 file (3 BFF route, 1 hook, 1 store, 1 swipe-deck, 1 filter-dialog, 1 test).
- **Sửa**: `app/(app)/home/page.tsx` (replaced placeholder).

## 6. Việc chưa làm (handoff PHASE-11+)
- IT (matching-svc) vẫn chưa chạy được local vì Go chưa cài → defer CI.
- Pull-to-refresh mobile gesture — defer PHASE-13.
- True bottom-sheet (vaul) — chỉ thêm khi UX yêu cầu; Dialog đủ dùng.
- PHASE-11 sẽ làm Friend Requests (SCR-14/15/16).
