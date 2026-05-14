# PHASE-19 Report — POST-MVP cleanup (Web Push + CSP nonce + type debt)
**Date**: 2026-05-14
**Status**: ✅ **Done** — FE complete; cần BE finalize push endpoints để bật `BACKEND_PUSH_READY=1`.

> PHASE-19 không nằm trong 18-phase plan gốc; là "POST-MVP" branch theo IMPLEMENTATION_PLAN §Lưu ý "21 → 18 rút gọn".

## 1. Scope đã làm

### 19a — Web Push end-to-end (FE)
- [src/web/src/hooks/use-push.ts](src/web/src/hooks/use-push.ts) — usePushInfo (3-state: unsupported/denied/supported), useVapidPublicKey, useSubscribePush, useUnsubscribePush + helper `urlBase64ToUint8Array`.
- [src/web/src/app/api/push/vapid/route.ts](src/web/src/app/api/push/vapid/route.ts) — BFF GET VAPID public key.
- [src/web/src/app/api/push/subscribe/route.ts](src/web/src/app/api/push/subscribe/route.ts) — BFF POST PushSubscription (zod validate endpoint URL + keys).
- [src/web/src/app/api/push/unsubscribe/route.ts](src/web/src/app/api/push/unsubscribe/route.ts) — BFF POST unsubscribe by endpoint.
- [src/web/src/components/settings/push-toggle.tsx](src/web/src/components/settings/push-toggle.tsx) — UI toggle 3-state rendering.
- [src/web/src/app/(app)/settings/notifications/page.tsx](src/web/src/app/(app)/settings/notifications/page.tsx) — wire `<PushToggle />` lên đầu page.

### 19b — CSP nonce migration
- [src/web/src/lib/security/csp.ts](src/web/src/lib/security/csp.ts) — `buildCsp({nonce, isDev, backendUrl, wsUrl})` builder + `generateNonce()` Edge-runtime safe + UT.
- [src/web/src/lib/security/csp.test.ts](src/web/src/lib/security/csp.test.ts) — 4 test.
- [src/web/src/middleware.ts](src/web/src/middleware.ts) — generate nonce per request + set `Content-Security-Policy` header + pass `x-nonce` header để Next 14 auto-apply vào hydration scripts.
- [src/web/next.config.mjs](src/web/next.config.mjs) — bỏ CSP từ static headers (chỉ giữ X-Frame, X-Content-Type, COOP/CORP, HSTS, etc.); CSP nay dynamic per-request.

### 19c — Type cleanup
- [src/web/src/hooks/use-block-list.ts](src/web/src/hooks/use-block-list.ts) — rewrite typed `BlockedUser[]` + `BlockListResponse` + helper `unwrap<T>()`.
- [src/web/src/components/settings/block-list-screen.tsx](src/web/src/components/settings/block-list-screen.tsx) — rewrite dùng `PrivateAvatar` + `EmptyState`, confirm before clearAll, bỏ `any`.
- [src/web/src/hooks/use-report.ts](src/web/src/hooks/use-report.ts) — rewrite typed `ReportRequest` + `ReportResponse` + `REPORT_REASONS` const tuple + multipart support cho evidence.
- [src/web/src/components/report/report-flow-screen.tsx](src/web/src/components/report/report-flow-screen.tsx) — rewrite typed `ReportReason`, optional `roomId`/`messageId` props, evidence size cap.
- [src/web/src/app/api/report/route.ts](src/web/src/app/api/report/route.ts) — rewrite: cookie auth + zod + multipart branch + JSON branch + MIME whitelist (jpeg/png/webp) + 5MB×5 limit + env flag.

## 2. Quyết định kỹ thuật

- **CSP fallback layered**: production CSP có `'strict-dynamic' 'nonce-XXX' 'unsafe-inline'` cho script-src. Theo CSP3 spec, browser hỗ trợ strict-dynamic IGNORE `'unsafe-inline'` (an toàn); browser cũ fall-back qua `'unsafe-inline'` (kém an toàn nhưng vẫn chạy). Bỏ hẳn `'unsafe-inline'` lẽ ra phải break browser cũ; trade-off accept.
- **Edge-runtime nonce**: `crypto.getRandomValues` + `btoa` works in Edge runtime; không dùng Node `crypto`.
- **Push UI 3-state**: unsupported (Safari iOS chưa hỗ trợ trên non-PWA-installed) / denied (revoke từ browser settings) / supported. Tránh nhầm lẫn user.
- **Multipart proxy**: BFF rebuild `FormData` thay vì stream pipe (Next 14 không hỗ trợ ReadableStream forwarding cho multipart). Chấp nhận double memory cho evidence files (tối đa 25MB total).
- **MIME server-side**: chỉ trust extension; BE phải check magic-bytes (đã document trong route comment).
- **Single source-of-truth**: types ở hook file, BFF route import từ hook (giữ pattern PHASE-16/17).

## 3. Test

- **UT mới**: 4 test cho `buildCsp` + `generateNonce` (~59 total nay).
- **Push**: defer UT vì cần mock `Notification`, `PushManager`, `serviceWorker.ready` — phức tạp; cover qua Playwright E2E ở PHASE-18b followup.
- **CSP**: verify thủ công sau deploy bằng `curl -I` xem `Content-Security-Policy` header có nonce + strict-dynamic.

## 4. Bug & Improve summary

- **BugList.md**: +6 entry (push partial pending BE, push permission gesture, CSP nonce done, middleware nonce done, type cleanup, report multipart security).
- **ImproveDocument.md**: +3 entry (push BE gap, CSP nonce done, report multipart BE gap).
- **ImproveSecurityDocument.md**: +6 entry (A04 push consent, A05 push schema, A03 CSP nonce, A03 report MIME, A01 report auth, A07 push endpoint hash pending).
- **ImproveCodingConventionDocument.md**: +3 entry (inline helper, csp lib extract, REPORT_REASONS single source).

## 5. API/Schema/Data đã chốt

### BFF endpoints
- `GET /api/push/vapid` → `{ vapid_public_key: string }`
- `POST /api/push/subscribe` body `{ endpoint, expirationTime, keys: { p256dh, auth } }` → `{ status: "ok" }`
- `POST /api/push/unsubscribe` body `{ endpoint }` → `{ status: "ok" }`
- `POST /api/report` (JSON or multipart) → `{ status: "ok", report_id }`

### Backend endpoints cần BE implement
- `GET /api/v1/push/vapid` — return application server public key
- `POST /api/v1/push/subscribe` — store subscription per (user, endpoint)
- `POST /api/v1/push/unsubscribe` — soft-delete by endpoint
- `POST /api/v1/reports` — accept JSON + multipart; write `reports` table; trigger admin notification
- Worker process to fanout `notifications` → `web-push` send for each active subscription

### Env flags
- `BACKEND_PUSH_READY=1` — unlock 19a real backend
- `BACKEND_REPORT_READY=1` — unlock 19c real backend

### CSP headers (prod) per request
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-<base64>' 'strict-dynamic' 'unsafe-inline'; style-src 'self' 'nonce-<base64>' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' <BACKEND_BASE_URL> <WS_BASE_URL>; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```

## 6. Cảnh báo cho phase sau / maintenance

- **iOS Safari Push**: chỉ hoạt động khi app được "Add to Home Screen" (iOS 16.4+). Document trong DEPLOYMENT.md.
- **Service Worker push routing**: hiện tại SW (PHASE-18a) chỉ render notification; chưa map theo `notifications.type` để deep-link. Có thể bổ sung ở `sw.js` handler.
- **Lighthouse**: nonce-based CSP cải thiện điểm Best Practices; verify khi CI chạy.
- **`app-lock-screen`**: vẫn stub WebAuthn — cần phase riêng để integrate hoặc remove khỏi UI.
- **Old `Mabimat-...` admin path**: nếu chưa BFG clean git history, làm trước go-live.

## 7. Snapshot index

- Files created: 9 (use-push, push-toggle, 3 push BFF route, csp.ts, csp.test.ts, PHASE-19 report).
- Files modified: 6 (settings/notifications page, use-block-list, block-list-screen, use-report, report-flow-screen, report BFF route, middleware, next.config).
- Tag git khuyến nghị: `phase-19-done` sau khi verify.
