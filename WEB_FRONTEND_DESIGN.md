# Web Frontend Design — Private LevelUp Dating

**Phiên bản**: 2.0 (Web-first)
**Ngày**: 01/05/2026
**Trạng thái**: Thiết kế (chưa implement)
**Thay thế**: Bản Flutter native trước đây (xem `_archive/mobile-flutter-spec/` nếu cần tham khảo)

> **Quyết định kiến trúc**: Chuyển toàn bộ frontend từ Flutter mobile sang **Web responsive** (PWA-ready). Native iOS/Android sẽ phát triển sau dựa trên cùng API hợp đồng (REST + WSS) đã ổn định.

---

## 1. Lý do chuyển sang Web

| Vấn đề với Native (Flutter) | Lợi ích khi chuyển Web |
|-----------------------------|------------------------|
| Phải qua app store review (Apple/Google), chậm release | Deploy bất kỳ lúc nào, A/B test dễ |
| Người dùng nội bộ doanh nghiệp đã quen browser/intranet | Không cần cài app, mở link là dùng |
| SSO công ty đã có sẵn cho web (OIDC) | Tận dụng cookie/session SSO sẵn có |
| Yêu cầu thiết bị hỗ trợ → giới hạn người dùng | Dùng được trên laptop, tablet, mobile browser |
| Build pipeline 3 OS phức tạp | 1 build duy nhất, CI/CD đơn giản |
| Native dating app trong môi trường công sở dễ bị nhạy cảm | Web giấu trong tab browser, kín đáo hơn |

---

## 2. Stack công nghệ

### Frontend Core

| Hạng mục | Công nghệ | Phiên bản | Lý do |
|----------|-----------|-----------|-------|
| **Framework** | Next.js (App Router) | 14.x | SSR/SSG, file-based routing, RSC, middleware, edge-ready |
| **Ngôn ngữ** | TypeScript | 5.x (strict) | Type-safe API contract với Go backend |
| **Styling** | TailwindCSS | 3.x | Utility-first, dễ responsive, ít CSS custom |
| **UI components** | shadcn/ui | latest | Headless + a11y tốt, copy-paste nên control toàn bộ |
| **Icons** | lucide-react | latest | Tree-shakable, đồng bộ với shadcn |
| **Form** | react-hook-form + zod | latest | Validation type-safe, ít re-render |
| **State (client)** | Zustand | 4.x | Nhẹ, không boilerplate, persist middleware |
| **Server state** | TanStack Query (React Query) | 5.x | Cache, retry, optimistic update, devtools |
| **HTTP client** | ky (hoặc fetch wrapper) | latest | Nhỏ gọn, retry/hook đầy đủ |
| **WebSocket** | Native `WebSocket` API + custom hook | — | Cho chat realtime |
| **SSE** | `EventSource` API | — | Cho push notification (lighter weight) |
| **WebRTC** | `simple-peer` (sau, cho voice call L3+) | — | Browser native, qua Mediasoup SFU |
| **Date** | date-fns | 3.x | Tree-shakable hơn dayjs cho i18n VN |
| **i18n** | next-intl | 3.x | App Router-native, type-safe message keys |
| **Animation** | framer-motion | 11.x | Cho card swipe, page transition |
| **Toast** | sonner | latest | Đẹp, nhẹ, đi kèm shadcn |

### Tooling

| Hạng mục | Công nghệ |
|----------|-----------|
| Package manager | **pnpm** 9.x |
| Bundler | Next.js (Turbopack dev / SWC build) |
| Lint | ESLint 9 + `@typescript-eslint` + `eslint-plugin-react` |
| Format | Prettier + `prettier-plugin-tailwindcss` |
| Test (unit) | Vitest + Testing Library |
| Test (E2E) | Playwright |
| Pre-commit | husky + lint-staged |
| API mock (dev) | MSW (Mock Service Worker) |

### Production

| Hạng mục | Công nghệ |
|----------|-----------|
| Container | Docker (multi-stage, `node:20-alpine` → `nginx:alpine` static export hoặc `node:20-alpine` runtime) |
| Reverse proxy | Vẫn dùng **Nginx hiện tại** (`src/nginx/nginx.conf`) — thêm upstream `web` |
| CDN | Có thể cache static assets ở CloudFront / Cloudflare |
| SSO | OIDC/PKCE — flow chạy hoàn toàn trên web (redirect-based), token lưu trong **httpOnly cookie** do Next.js Route Handler quản lý |

---

## 3. Cấu trúc thư mục

```
src/web/
├── public/                          # Static assets (favicon, manifest, og-image)
├── src/
│   ├── app/                         # Next.js App Router
│   │   ├── (public)/                # Route group — không cần auth
│   │   │   ├── sign-in/page.tsx
│   │   │   ├── auth/callback/page.tsx
│   │   │   └── onboarding/page.tsx
│   │   ├── (app)/                   # Route group — yêu cầu auth (middleware redirect)
│   │   │   ├── layout.tsx           # Shell: sidebar + topbar + bottom-nav (mobile)
│   │   │   ├── home/page.tsx        # SCR-11
│   │   │   ├── profile/
│   │   │   │   ├── setup/[step]/page.tsx   # SCR-07/08/09
│   │   │   │   ├── me/page.tsx             # SCR-10
│   │   │   │   ├── edit/page.tsx
│   │   │   │   └── [id]/page.tsx           # SCR-12 preview
│   │   │   ├── search/page.tsx      # SCR-13
│   │   │   ├── requests/
│   │   │   │   ├── incoming/page.tsx       # SCR-15
│   │   │   │   └── sent/page.tsx           # SCR-16
│   │   │   ├── rooms/
│   │   │   │   ├── page.tsx                # Danh sách friend rooms
│   │   │   │   └── [roomId]/
│   │   │   │       ├── page.tsx            # Chat (SCR-18)
│   │   │   │       ├── icebreakers/page.tsx
│   │   │   │       ├── voice/page.tsx      # SCR-22
│   │   │   │       ├── vote/page.tsx       # Level vote
│   │   │   │       └── reveal/page.tsx     # L5 reveal
│   │   │   ├── notifications/page.tsx
│   │   │   ├── settings/...
│   │   │   └── admin/                      # Admin panel (SCR-41..45)
│   │   ├── api/                     # Route Handlers (BFF pattern)
│   │   │   ├── auth/
│   │   │   │   ├── callback/route.ts       # Đổi code → JWT, set httpOnly cookie
│   │   │   │   ├── refresh/route.ts
│   │   │   │   └── logout/route.ts
│   │   │   └── sse/notifications/route.ts  # Proxy SSE từ room-svc
│   │   ├── layout.tsx               # Root layout (providers, fonts, metadata)
│   │   ├── globals.css
│   │   └── error.tsx / not-found.tsx
│   ├── components/
│   │   ├── ui/                      # shadcn primitives (button, card, dialog…)
│   │   ├── layout/                  # AppShell, Sidebar, Topbar, BottomNav
│   │   ├── feature/                 # Feature components (per module)
│   │   │   ├── auth/
│   │   │   ├── profile/
│   │   │   ├── suggestions/         # SuggestionCard, SwipeDeck
│   │   │   ├── chat/                # MessageList, MessageInput, IcebreakerPanel
│   │   │   ├── voice/
│   │   │   └── level/               # LevelProgress, LevelVoteForm
│   │   └── shared/                  # Avatar, EmptyState, ErrorBoundary, Skeleton
│   ├── hooks/
│   │   ├── use-websocket.ts
│   │   ├── use-sse.ts
│   │   ├── use-debounced.ts
│   │   └── use-auth.ts
│   ├── lib/
│   │   ├── api/                     # API client + endpoints theo service
│   │   │   ├── client.ts            # ky instance, interceptor JWT, retry
│   │   │   ├── auth.api.ts
│   │   │   ├── profile.api.ts
│   │   │   ├── matching.api.ts
│   │   │   ├── room.api.ts
│   │   │   └── admin.api.ts
│   │   ├── stores/                  # Zustand stores (client-side state)
│   │   │   ├── auth.store.ts
│   │   │   ├── ui.store.ts          # theme, sidebar open, modals
│   │   │   └── chat.store.ts        # tin nhắn cục bộ, typing indicator
│   │   ├── ws/                      # WebSocket manager singleton
│   │   ├── crypto/                  # Helpers (PKCE code_verifier, HMAC)
│   │   ├── utils.ts                 # cn(), formatDate, etc.
│   │   └── constants.ts
│   ├── types/                       # TypeScript types — generated từ OpenAPI
│   │   ├── api.d.ts                 # Generated by `openapi-typescript`
│   │   └── domain.ts                # Domain types (User, Room, Suggestion…)
│   ├── messages/                    # next-intl JSON
│   │   ├── vi.json                  # Mặc định
│   │   └── en.json
│   └── middleware.ts                # Auth guard, locale detection
├── tests/
│   ├── e2e/
│   └── unit/
├── .env.example
├── next.config.mjs
├── tailwind.config.ts
├── tsconfig.json
├── package.json
└── Dockerfile
```

---

## 4. Routing & Auth flow

### Route groups
- `(public)` — không có auth, public layout (centered card)
- `(app)` — bọc bởi `middleware.ts` kiểm tra cookie `pld_session`. Nếu không hợp lệ → redirect `/sign-in`.
- `(admin)` — kiểm tra thêm role `is_admin` từ JWT claim.

### OIDC/PKCE flow trên web (BFF pattern)

```
Browser                Next.js (web)             SSO (Keycloak/IDP)        auth-svc (Go)
   │                        │                            │                       │
   │  GET /sign-in          │                            │                       │
   │───────────────────────▶│                            │                       │
   │                        │  Generate code_verifier    │                       │
   │                        │  Store in httpOnly cookie  │                       │
   │  302 → SSO authorize?...code_challenge=...          │                       │
   │◀───────────────────────│                            │                       │
   │  GET .../authorize     │                            │                       │
   │────────────────────────────────────────────────────▶│                       │
   │  302 → /api/auth/callback?code=xxx                  │                       │
   │◀────────────────────────────────────────────────────│                       │
   │  GET /api/auth/callback?code=xxx                    │                       │
   │───────────────────────▶│  POST /auth/oidc/exchange  │                       │
   │                        │   { code, code_verifier }  │                       │
   │                        │───────────────────────────────────────────────────▶│
   │                        │   { jwt, refresh_token }   │                       │
   │                        │◀───────────────────────────────────────────────────│
   │   Set-Cookie: pld_session=JWT (httpOnly, Secure, SameSite=Lax)              │
   │   302 → /home          │                            │                       │
   │◀───────────────────────│                            │                       │
```

**Lưu ý bảo mật**:
- `code_verifier` lưu trong httpOnly cookie tạm thời (`pld_pkce`, TTL 5 phút), xóa sau callback.
- `pld_session` cookie: `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=900` (15 phút).
- Refresh token lưu trong cookie riêng `pld_refresh` (HttpOnly, longer TTL).
- Mọi gọi tới backend Go đi qua **Route Handler proxy** của Next.js, cookie được forward thành `Authorization: Bearer …`. Browser **không bao giờ thấy raw JWT**.

### Middleware (`src/middleware.ts`)

```ts
// Pseudo-spec — không phải code triển khai
export function middleware(req) {
  const session = req.cookies.get('pld_session')
  const path = req.nextUrl.pathname

  if (path.startsWith('/admin')) return requireAdminClaim(session)
  if (isProtectedRoute(path) && !session) return redirect('/sign-in')
  if (path === '/sign-in' && session) return redirect('/home')
  return NextResponse.next()
}
```

---

## 5. State Management

### Server state — TanStack Query
Quy ước key:
```
['suggestions', { limit, filters }]
['friend-requests', 'incoming']
['friend-requests', 'sent']
['rooms']
['room', roomId]
['messages', roomId, { cursor }]
['profile', 'me']
['profile', userId]
['notifications', { unreadOnly }]
```
- `staleTime`: 5 phút cho suggestions, 30s cho rooms list, 0 cho messages (luôn refetch).
- Cache invalidation chuẩn: `queryClient.invalidateQueries({ queryKey: ['…'] })`.
- Optimistic update cho: send friend request, send message, like/skip suggestion.

### Client state — Zustand
| Store | Trách nhiệm |
|-------|-------------|
| `authStore` | `user`, `status`, `isAdmin`, `signOut()` (mirror cookie cho UI dùng) |
| `uiStore` | `theme`, `sidebarOpen`, `activeModal`, `toastQueue` |
| `chatStore` | `draftMessages[roomId]`, `typingUsers[roomId]`, `unreadCounts` |
| `wsStore` | `connectionStatus`, `lastError`, reconnect attempts |

### Realtime

| Kênh | Công nghệ | Endpoint | Mục đích |
|------|-----------|----------|----------|
| **Notifications** | SSE | `GET /api/sse/notifications` (proxy → `room-svc /v1/sse/notifications`) | Friend request, level vote ready, new match, system alerts |
| **Chat** | WebSocket | `wss://host/ws?token=…` (proxy hoặc direct, kèm cookie auth) | Tin nhắn realtime, typing, presence |
| **Voice signaling** | WebSocket | Cùng connection với chat hoặc kênh riêng `/ws/voice` | SDP offer/answer, ICE candidates |
| **Voice media** | WebRTC qua Mediasoup SFU | UDP (TURN fallback) | Audio masked stream |

**SSE vs WebSocket**:
- **SSE** (1 chiều, server → client) cho notification: nhẹ hơn, auto-reconnect built-in, tận dụng HTTP/2 multiplexing.
- **WebSocket** (2 chiều) cho chat: cần gửi message và receive realtime, có typing indicator.
- Browser limit: 6 SSE connection/origin với HTTP/1.1, **không giới hạn với HTTP/2** (Nginx hiện tại đã bật HTTP/2 → OK).

---

## 6. Responsive & Layout

### Breakpoints (Tailwind default)
- `sm` 640px — mobile
- `md` 768px — tablet
- `lg` 1024px — desktop nhỏ
- `xl` 1280px — desktop
- `2xl` 1536px — wide

### Layout shells

| Viewport | Shell |
|----------|-------|
| `< md` | **Mobile-first**: bottom nav (Home/Friends/Chat/Profile), full-screen page, drawer cho menu |
| `≥ md` | **Desktop**: sidebar trái cố định 240px, topbar 56px, content area + right rail (240px optional cho chat list) |

Tất cả screen ưu tiên thiết kế **mobile-first**, sau đó mở rộng cho desktop.

### Theme
- **Dark mode mặc định** (theo phong cách app dating, đỡ chói khi dùng giờ nghỉ)
- Light mode tùy chọn — Zustand `uiStore.theme` + Tailwind `dark:` variant
- Brand color: tím `#7c6aef` (đồng bộ với `ArchitectureDesign.html`)

---

## 7. Bảo mật Web-specific

| Nguy cơ | Biện pháp |
|---------|-----------|
| **XSS** | React mặc định escape; cấm `dangerouslySetInnerHTML`; CSP header strict |
| **CSRF** | SameSite=Lax cookie + double-submit token cho mutation routes |
| **Token theft** | JWT chỉ ở **httpOnly cookie**, không bao giờ vào `localStorage` |
| **Clickjacking** | `X-Frame-Options: DENY`, `frame-ancestors 'none'` |
| **PII trên URL** | Không bao giờ đặt user_id/email vào query string. Dùng pseudo_id |
| **Session fixation** | Rotate session cookie khi login + khi escalate role |
| **Lộ source map prod** | `productionBrowserSourceMaps: false` |
| **Secrets trong bundle** | Mọi key gắn `NEXT_PUBLIC_` mới expose; secret OIDC chỉ ở server-side |
| **PII filter** | Vẫn do backend làm; client chỉ render kết quả |

### CSP đề xuất (gắn ở `next.config.mjs` headers)
```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';      /* tailwind inject */
img-src 'self' data: https://cdn.privatelevelup.dating https://*.minio.local;
connect-src 'self' wss://api.privatelevelup.dating;
font-src 'self' data:;
frame-ancestors 'none';
form-action 'self';
upgrade-insecure-requests;
```

---

## 8. Map screen → route → file

| SCR | Tên | Route | File component chính |
|-----|-----|-------|----------------------|
| SCR-01 | Splash / Loading | `/` (gateway page) | `app/page.tsx` |
| SCR-02 | Onboarding Walkthrough | `/onboarding` | `app/(public)/onboarding/page.tsx` |
| SCR-03 | SSO Sign-In | `/sign-in` | `app/(public)/sign-in/page.tsx` |
| SCR-04 | Verification Status | `/verification` | `app/(app)/verification/page.tsx` |
| SCR-05 | ReVerify Prompt | `/verification/reverify` | … |
| SCR-06 | Account Deactivated | `/account/deactivated` | … |
| SCR-07 | Profile Step1: Basic | `/profile/setup/1` | … |
| SCR-08 | Profile Step2: Interests | `/profile/setup/2` | … |
| SCR-09 | Profile Step3: Preferences | `/profile/setup/3` | … |
| SCR-10 | My Profile | `/profile/me` | … |
| SCR-11 | Home / AI Suggestions | `/home` | `app/(app)/home/page.tsx` |
| SCR-12 | Match Profile Preview | `/profile/[id]` | … |
| SCR-13 | Search / Filter | `/search` | … |
| SCR-14 | Send Request Modal | Dialog overlay | `components/feature/suggestions/SendRequestDialog.tsx` |
| SCR-15 | Incoming Requests | `/requests/incoming` | … |
| SCR-16 | Sent Requests | `/requests/sent` | … |
| SCR-17 | Friend Rooms List | `/rooms` | … |
| SCR-18 | Chat Room | `/rooms/[roomId]` | … |
| SCR-19 | Icebreaker Panel | `/rooms/[roomId]/icebreakers` | … |
| SCR-20 | Voice Note Recorder | Dialog | `components/feature/chat/VoiceNoteDialog.tsx` |
| SCR-21 | Voice Call (Mask) | `/rooms/[roomId]/voice` | … |
| SCR-22 | In-Call UI | full-screen overlay | … |
| SCR-23 | Level Progress | Banner trong `/rooms/[roomId]` | … |
| SCR-24 | Level Vote Form | `/rooms/[roomId]/vote` | … |
| SCR-25 | Level Result Reveal | Dialog | … |
| SCR-26 | Vote Stop Confirm | Dialog | … |
| SCR-27 | Room Closed | `/rooms/[roomId]/closed` | … |
| SCR-28 | Block User | Dialog | … |
| SCR-29 | Report User | `/rooms/[roomId]/report` | … |
| SCR-30 | Level 5 Reveal Request | Dialog | … |
| SCR-31 | Mutual Reveal Result | `/rooms/[roomId]/reveal` | … |
| SCR-32 | Schedule Date | Dialog | … |
| SCR-33 | Commit Request | Dialog | … |
| SCR-34 | Partnership Confirmed | `/partnership` | … |
| SCR-35 | Partner Unavailable | Dialog | … |
| SCR-36 | Notifications List | `/notifications` | … |
| SCR-37 | Notification Settings | `/settings/notifications` | … |
| SCR-38 | Settings Main | `/settings` | … |
| SCR-39 | Vacation Mode | `/settings/vacation` | … |
| SCR-40 | Account / Privacy | `/settings/account` | … |
| SCR-41 | Admin Login | `/admin/sign-in` | … |
| SCR-42 | Admin Dashboard | `/admin` | … |
| SCR-43 | Reports Queue | `/admin/reports` | … |
| SCR-44 | User Detail (Admin) | `/admin/users/[id]` | … |
| SCR-45 | Audit Log | `/admin/audit` | … |

---

## 9. Mapping mẫu (chuyển đổi Flutter → Next.js)

Để đọc các file `screens/SCR-*.md` (đã được cập nhật từ Flutter sang web), dùng bảng này:

| Flutter / Dart | Web / Next.js tương đương |
|----------------|---------------------------|
| `Widget` / `StatelessWidget` | React component (function) |
| `StatefulWidget` + `setState` | `useState` / Zustand store |
| `ConsumerWidget` (Riverpod) | Component dùng `useQuery` / `useStore` hook |
| `FutureProvider` | `useQuery({ queryKey, queryFn })` |
| `StateNotifierProvider` | Zustand store hoặc `useReducer` |
| `StreamProvider` | `useEffect` + WebSocket/SSE hook |
| `ref.invalidate(provider)` | `queryClient.invalidateQueries({ queryKey })` |
| `GoRouter` / `GoRoute` | Next.js App Router (file-based) |
| `context.go('/x')` | `router.push('/x')` (`useRouter`) |
| `redirect:` callback | `middleware.ts` hoặc `redirect()` trong RSC |
| `SafeArea` | CSS `padding-safe` (env(safe-area-inset-*)) |
| `Scaffold + AppBar` | `<AppShell>` layout với topbar |
| `BottomNavigationBar` | `<BottomNav>` component (chỉ render `< md`) |
| `CachedNetworkImage` | `<Image>` của `next/image` |
| `Dismissible` (swipe) | `framer-motion` `<motion.div drag>` |
| `RefreshIndicator` | Pull-to-refresh hook trên mobile, button trên desktop |
| `flutter_secure_storage` | httpOnly cookie (server-set) |
| `SharedPreferences` | `localStorage` cho UI prefs (không chứa PII/token) |
| `Dio` interceptor | `ky.extend({ hooks: { … } })` |
| `Material Design 3` | shadcn/ui + Tailwind |
| `CircularProgressIndicator` | shadcn `<Spinner>` hoặc lucide `<Loader2 className="animate-spin"/>` |
| `Dart class + factory.fromJson` | TypeScript `interface` + zod schema parse |
| File `lib/screens/.../xxx_screen.dart` | File `src/app/.../page.tsx` + components dưới `src/components/feature/` |

---

## 10. API Contract — không thay đổi

**Quan trọng**: Backend Go (auth/identity/profile/matching/room/admin) và schema MySQL **giữ nguyên**. Chỉ thay đổi client.

API contract giữ nguyên:
- REST: `/api/v1/{auth,identity,profile,suggestions,interactions,friend-requests,friend-rooms,reports,admin}/...`
- WebSocket: `wss://host/ws?token=…`
- SSE (mới — cần thêm endpoint ở `room-svc`): `GET /api/v1/sse/notifications` với `Accept: text/event-stream`

Sẽ generate `src/types/api.d.ts` từ OpenAPI spec bằng `openapi-typescript` để type-safe end-to-end.

---

## 11. Backend thay đổi cần thiết (nhỏ)

| Thay đổi | Service | Lý do |
|----------|---------|-------|
| Thêm endpoint SSE notifications | `room-svc` | Web prefer SSE cho notification (đã chọn ở stack) |
| OIDC redirect URI thêm web origin | `auth-svc` config | `https://web.privatelevelup.dating/api/auth/callback` |
| CORS allowlist (chỉ cho dev) | Nginx | Dev: `http://localhost:3000`. Prod: same-origin nên không cần |
| WebSocket auth chấp nhận cookie | `room-svc` ws upgrade | Hiện đang nhận `?token=…`; thêm support `Cookie: pld_session` |

---

## 12. Plan triển khai (đề xuất, theo phase)

| Phase | Nội dung | Output |
|-------|----------|--------|
| **0** | Scaffold project Next.js, tooling, CI | `src/web/` chạy được `pnpm dev` |
| **1** | Auth flow + middleware + AppShell layout | SCR-01, 02, 03, 04, 05, 06 |
| **2** | Profile setup + view | SCR-07, 08, 09, 10, 12 |
| **3** | Discovery + Friend request | SCR-11, 13, 14, 15, 16 |
| **4** | Friend rooms + Chat (text only) | SCR-17, 18, 19, 23 |
| **5** | Level vote + Level transitions | SCR-24, 25, 26, 27 |
| **6** | Voice note + Voice call | SCR-20, 21, 22 |
| **7** | Level 5 (reveal/date/commit) + Partnership | SCR-30..35 |
| **8** | Safety: block, report, settings | SCR-28, 29, 36..40 |
| **9** | Admin panel | SCR-41..45 |
| **10** | PWA manifest + offline shell + perf tuning | Lighthouse > 90 |
| **11** *(sau)* | Native mobile (React Native hoặc quay lại Flutter) | Tái dùng API + design tokens |

---

## 13. Tài liệu liên quan

- [ArchitectureDesign.html](ArchitectureDesign.html) — Sơ đồ kiến trúc hệ thống tổng (đã update phần client)
- [ScreenFlow.html](ScreenFlow.html) — Sơ đồ flow giữa các màn hình
- [GENERATION_SUMMARY.md](GENERATION_SUMMARY.md) — Tổng kết bộ tài liệu screen
- [src/SETUP_GUIDE.md](src/SETUP_GUIDE.md) — Hướng dẫn setup môi trường (đã update phần web)
- [schema.sql](schema.sql) — DB schema (không đổi)
- [screens/SCR-*.md](screens) — Spec chi tiết từng screen (đã update Web sections)

---

**Người soạn**: AI design generator
**Bản thay thế cho**: Flutter mobile spec v1.x
