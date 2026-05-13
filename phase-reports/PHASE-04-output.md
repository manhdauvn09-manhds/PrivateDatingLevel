# PHASE-04 Report — App Shell + Layout + Theme + i18n
**Date**: 2026-05-02
**Status**: ✅ Done

## 1. Scope đã làm

**File mới tạo (FE)**:
- [src/web/src/i18n/request.ts](../src/web/src/i18n/request.ts), [src/web/src/i18n/server.ts](../src/web/src/i18n/server.ts), [src/web/src/i18n/messages/vi.json](../src/web/src/i18n/messages/vi.json), [src/web/src/i18n/messages/en.json](../src/web/src/i18n/messages/en.json) — next-intl v4 setup, vi mặc định.
- [src/web/src/stores/ui-store.ts](../src/web/src/stores/ui-store.ts) — Zustand `theme/locale/sidebarCollapsed` (persist `pld_ui`).
- [src/web/src/stores/auth-store.ts](../src/web/src/stores/auth-store.ts) — UI mirror của session, **không** chứa token.
- [src/web/src/components/providers/providers.tsx](../src/web/src/components/providers/providers.tsx), [src/web/src/components/providers/theme-applier.tsx](../src/web/src/components/providers/theme-applier.tsx) — TanStack Query + Toaster + theme apply.
- [src/web/src/components/layout/app-shell.tsx](../src/web/src/components/layout/app-shell.tsx), [src/web/src/components/layout/sidebar.tsx](../src/web/src/components/layout/sidebar.tsx), [src/web/src/components/layout/topbar.tsx](../src/web/src/components/layout/topbar.tsx), [src/web/src/components/layout/bottom-nav.tsx](../src/web/src/components/layout/bottom-nav.tsx), [src/web/src/components/layout/nav-items.ts](../src/web/src/components/layout/nav-items.ts) — responsive shell.
- [src/web/src/app/(public)/layout.tsx](../src/web/src/app/(public)/layout.tsx), [src/web/src/app/(app)/layout.tsx](../src/web/src/app/(app)/layout.tsx), [src/web/src/app/(admin)/layout.tsx](../src/web/src/app/(admin)/layout.tsx) — 3 route group layouts.
- [src/web/src/middleware.ts](../src/web/src/middleware.ts) — skeleton, no auth check (PHASE-06).
- [src/web/src/lib/api/client.ts](../src/web/src/lib/api/client.ts) — `ky` instance + 401-retry single-flight refresh.
- [src/web/src/lib/ws/manager.ts](../src/web/src/lib/ws/manager.ts) — WS skeleton + auto-reconnect (exponential backoff).
- [src/web/src/hooks/use-sse.ts](../src/web/src/hooks/use-sse.ts) — `EventSource` hook (`withCredentials`).
- [src/web/src/app/(app)/playground/page.tsx](../src/web/src/app/(app)/playground/page.tsx) — demo page.
- [src/web/src/types/api.d.ts](../src/web/src/types/api.d.ts) — generated từ `openapi.yaml`.
- Tests: `ui-store.test.ts`, `sidebar.test.tsx`.

**File sửa**:
- [src/web/src/app/layout.tsx](../src/web/src/app/layout.tsx) — wrap `<NextIntlClientProvider>` + `<Providers>`; render server-side locale.
- [src/web/next.config.mjs](../src/web/next.config.mjs) — `createNextIntlPlugin("./src/i18n/request.ts")`.
- [src/web/package.json](../src/web/package.json) — devDep `openapi-typescript@7.6.1` + script `gen:api`.

## 2. Quyết định kỹ thuật

- **next-intl v4 không split-segment**: cookie `NEXT_LOCALE` quyết định locale, không cần `[locale]/` route → giữ URL ngắn cho UX nội bộ.
- **Theme**: dark mặc định + lưu vào `localStorage` qua Zustand `persist`; class `dark` apply runtime để tránh flash (đã có `suppressHydrationWarning`).
- **API client**: `ky` 2.x đổi API → dùng `prefix: "/api"` + state-object hooks; 401 retry **single-flight** để N request đồng thời chỉ refresh 1 lần.
- **WS auth**: chỉ same-origin URL → cookie `pld_session` tự đính kèm; **không** truyền token qua query param.
- **SSE**: `EventSource` với `withCredentials: true`; cookie cùng domain hoạt động qua nginx proxy `/api/v1/sse/*` (PHASE-03).
- **Middleware**: skeleton intentionally permissive — PHASE-06 sẽ thay logic auth thật.

## 3. Gates

| Gate                | Kết quả  | Note |
|---------------------|----------|------|
| Typecheck (tsc)     | ✅ pass  | 0 errors |
| Lint (next lint)    | ✅ pass  | 0 warnings |
| Unit tests (vitest) | ✅ 7/7   | ui-store, sidebar, splash |
| Build (next build)  | ✅ pass  | 6 routes static-generated |
| Security (S5)       | ✅ done  | 3 entry mới (middleware, SSE creds, WS no-token-in-URL) |
| Convention (S6)     | ✅ done  | 3 entry mới (provider order, nav magic strings, i18n typing) |

## 4. Bug đã log

3 entry PHASE-04 trong [BugList.md](../BugList.md): ky 2.x signature, NAV_KEYS warning, +1 carryover từ PHASE-03 (Go local).

## 5. Doc liên-phase

- Cookie `pld_session` đã được giả định khắp client; PHASE-06 phải set đúng tên.
- `openapi.yaml` (PHASE-03) → `src/types/api.d.ts` đã có; PHASE-06 sẽ import types khi viết route handler.
- Nav items list trong `nav-items.ts` là source-of-truth — phase sau thêm/đổi route phải chỉnh ở đây.

## 6. Pending / theo dõi

- PHASE-05: shadcn add bộ primitives + Storybook/playground showcase.
- PHASE-06: viết route handler `/api/auth/*`, hoàn thiện middleware.
- CI: PHASE-04 chưa thêm Go matrix; defer sang PHASE-18a (CD/release).

## 7. Câu hỏi cho user

OK PHASE-05 (Design System — shadcn primitives + shared components)?
