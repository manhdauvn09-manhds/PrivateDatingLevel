# PHASE-06 Report — Auth Flow (BFF cookie + middleware)
**Date**: 2026-05-02
**Status**: ✅ Done

## 1. Scope đã làm

**File mới (BFF route handlers `app/api/auth/*`)**:
- [src/web/src/app/api/auth/start/route.ts](../src/web/src/app/api/auth/start/route.ts) — initiate OIDC: PKCE verifier + challenge + state, set `pld_pkce` + `pld_oidc_state` cookies, 302 → SSO authorize URL.
- [src/web/src/app/api/auth/callback/route.ts](../src/web/src/app/api/auth/callback/route.ts) — verify state, exchange code via backend, set session cookies, redirect to `next_screen`.
- [src/web/src/app/api/auth/refresh/route.ts](../src/web/src/app/api/auth/refresh/route.ts) — single-flight rotate; 401 ⇒ wipe cookies.
- [src/web/src/app/api/auth/logout/route.ts](../src/web/src/app/api/auth/logout/route.ts) — best-effort backend revoke + always clear cookies.
- [src/web/src/app/api/auth/dev-login/route.ts](../src/web/src/app/api/auth/dev-login/route.ts) — fail-closed (`APP_ENV !== 'production' && ENABLE_DEV_LOGIN==='true'`); 404 nếu disabled.
- [src/web/src/app/api/auth/me/route.ts](../src/web/src/app/api/auth/me/route.ts) — passthrough `/api/v1/auth/me` cho splash + `useSession`.

**File mới (helpers `lib/auth/*`)**:
- [src/web/src/lib/auth/cookies.ts](../src/web/src/lib/auth/cookies.ts) — cookie name constants + `setSessionCookies/clearAuthCookies`. Cookies: `pld_session` (httpOnly, Path=/), `pld_refresh` (httpOnly, Path=/api/auth), `pld_status` (non-httpOnly, UI/middleware hint), `pld_pkce`, `pld_oidc_state` (5 phút TTL).
- [src/web/src/lib/auth/pkce.ts](../src/web/src/lib/auth/pkce.ts) — `generateCodeVerifier/Challenge/State` qua Web Crypto.
- [src/web/src/lib/auth/decide-redirect.ts](../src/web/src/lib/auth/decide-redirect.ts) — pure function quyết định redirect, dùng bởi middleware.
- [src/web/src/lib/auth/backend.ts](../src/web/src/lib/auth/backend.ts) — `callBackend<T>()` server-to-server fetch (không forward browser cookies).

**File mới (UI)**:
- [src/web/src/app/page.tsx](../src/web/src/app/page.tsx) — SCR-01 Splash (min 1.5s + branch theo `me.status`).
- [src/web/src/app/(public)/sign-in/page.tsx](../src/web/src/app/(public)/sign-in/page.tsx) — SCR-03 SSO + dev-login form.
- [src/web/src/app/(public)/onboarding/page.tsx](../src/web/src/app/(public)/onboarding/page.tsx) — SCR-02 walkthrough 3 pages, localStorage flag.
- [src/web/src/app/(app)/home/page.tsx](../src/web/src/app/(app)/home/page.tsx) — placeholder Home + Logout (PHASE-10 sẽ build full dashboard).
- [src/web/src/hooks/use-session.ts](../src/web/src/hooks/use-session.ts) — TanStack Query hook + mirror vào Zustand `authStore`.

**File sửa**:
- [src/web/src/middleware.ts](../src/web/src/middleware.ts) — wire `decideRedirect()`; 302 với `?next=` khi force `/sign-in`.
- [src/web/.env.example](../src/web/.env.example) — thêm `OIDC_AUTHORIZE_URL`, `OIDC_SCOPE`, `COOKIE_SECURE`, `APP_ENV`.
- [src/web/src/i18n/messages/{vi,en}.json](../src/web/src/i18n/messages/) — thêm namespaces `onboarding.*`, mở rộng `auth.*`.
- (xóa) `src/web/src/app/page.test.tsx` — page cũ replaced; logic mới được test ở `decide-redirect.test.ts` + `pkce.test.ts`.

**Tests**:
- [src/web/src/lib/auth/decide-redirect.test.ts](../src/web/src/lib/auth/decide-redirect.test.ts) — 8 tests cover unauth/auth/state-based redirect.
- [src/web/src/lib/auth/pkce.test.ts](../src/web/src/lib/auth/pkce.test.ts) — 3 tests (verifier format, RFC 7636 challenge vector, state token).
- [src/web/e2e/auth.spec.ts](../src/web/e2e/auth.spec.ts) — Playwright skeleton, skip nếu `PLAYWRIGHT_E2E_AUTH != 1` (Go backend chưa chạy local).

## 2. Quyết định kỹ thuật

- **Cookie design**: 3 + 2 cookies. `pld_session` (httpOnly Path=/) + `pld_refresh` (httpOnly Path=/api/auth, scope hẹp) + `pld_status` (non-httpOnly, low-sensitivity, để middleware Edge có thể quyết định mà không decode JWT). PKCE/state cookies TTL 5 phút.
- **Middleware Edge runtime** không decode JWT — dựa vào companion `pld_status` cookie. Trade-off: client có thể tamper status cookie để bypass redirect, **nhưng** thực tế sẽ bị backend trả 401/403 ngay; tampering không leak data. Backend là gate cuối.
- **OIDC `state` chống CSRF** + `next` query bảo vệ open-redirect (`safeNext()` chỉ accept path bắt đầu `/` không `//`).
- **`useSession`**: TanStack Query (key `["session","me"]`, staleTime 60s) là source-of-truth; mirror vào Zustand chỉ để client code đọc đồng bộ.
- **`callBackend()`** server-to-server, **không** forward browser cookie — luôn gắn `Authorization: Bearer` từ session cookie đã đọc; tránh nhầm lẫn auth context.
- **Splash min 1.5s** theo SCR-01 BR; abort timeout 5s rồi fallback `/sign-in`.
- **Dev-login** chỉ nhận `email` + optional `user_status`; không cho phép truyền access token thẳng.
- **Logout best-effort**: lỗi backend không chặn user logout client-side.

## 3. Gates

| Gate                | Kết quả  | Note |
|---------------------|----------|------|
| Typecheck (tsc)     | ✅ pass  | 0 errors |
| Lint (next lint)    | ✅ pass  | 0 warnings |
| Unit tests (vitest) | ✅ 25/25 | +11 tests mới (decide-redirect ×8, pkce ×3) |
| Build (next build)  | ✅ pass  | 12 routes (6 BFF auth + 5 pages); middleware bundle 26.8 kB |
| Security (S5)       | ✅ done  | 6 entry mới (httpOnly+SameSite, open-redirect, OIDC state, PKCE TTL, dev-login fail-closed, CSRF mitigation note) |
| Convention (S6)     | ✅ done  | 2 entry mới (cookie constants, decideRedirect tách pure) |
| E2E Playwright      | ⚠ skip   | Cần Go backend chạy + `PLAYWRIGHT_E2E_AUTH=1`. Defer verify ở CI/local manual. |

## 4. Bug đã log

3 entry PHASE-06 trong [BugList.md](../BugList.md):
- OIDC state mismatch CSRF (fixed bằng `pld_oidc_state` cookie verify).
- `next-intl` `t(key, { default })` không hợp lệ (fixed thêm key vào JSON).
- (Đã có entry security cho từng nguy cơ trong ImproveSecurityDocument.)

## 5. Doc liên-phase

- Cookie names + helpers ở [src/web/src/lib/auth/cookies.ts](../src/web/src/lib/auth/cookies.ts) là source-of-truth — phase sau dùng `import { COOKIE_SESSION } from "@/lib/auth/cookies"` thay vì hardcode chuỗi.
- `decideRedirect()` quy ước route public; PHASE-07 sẽ thêm `/verification` + `/account/deactivated` với state-based redirect đầy đủ.
- `useSession()` mirror vào `authStore` — phase sau **không** gọi `setUser()` trực tiếp; chỉ gọi `useSession()` để hydrate.
- `callBackend()` là wrapper bắt buộc cho mọi BFF route gọi backend; không dùng `fetch()` raw nữa.

## 6. Pending / theo dõi

- E2E real auth flow chưa chạy local (Go chưa cài). PHASE-18a sẽ thêm matrix CI Go + Playwright dev stack.
- CSRF double-submit token cho mutation BFF — defer PHASE-09 khi có form-driven mutation.
- Real OIDC issuer URL chưa cấu hình (`.env.example` placeholder). PHASE-18b sẽ inject từ secret manager.
- `pld_status` tampering risk documented — backend là gate cuối; có thể chuyển sang signed cookie ở PHASE-18b.
- WEB_FRONTEND_DESIGN.md §6 cập nhật cookie set + naming khi PHASE-07 ổn.

## 7. Câu hỏi cho user

OK PHASE-07 (Verification & Account States — SCR-04/05/06)?
