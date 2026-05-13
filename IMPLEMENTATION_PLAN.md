# Implementation Plan — Private LevelUp Dating (Web v2.0)

**Ngày lập**: 01/05/2026
**Phạm vi**: Implement web frontend Next.js 14 + bổ sung backend cần thiết
**Tổng số phase**: **18**
**Tiền đề**: Đã có WEB_FRONTEND_DESIGN.md, ArchitectureDesign.html v2, 45 SCR-*.md (đã transform sang web)

---

## 0. Quy ước chung — Áp dụng cho MỌI phase

### 0.1 Quy trình chuẩn 7 step (mỗi phase phải hoàn thành đủ)

| # | Step | Output / File log |
|---|------|-------------------|
| **S1** | **Implement** công việc của phase theo scope | Source code mới/sửa |
| **S2** | **Review & đánh giá lại kết quả phase** vừa làm. Bug → log vào `BugList.md` | `BugList.md` |
| **S3** | **Check liên hệ với phase trước** — không conflict, không phá vỡ, đã tối ưu chưa? Nếu sửa → log `ImproveDocument.md` | `ImproveDocument.md` |
| **S4** | **Unit test + Integration test** (IT chỉ chạy khi có module liên kết). Bug UT/IT → `BugList.md` | Test reports + `BugList.md` |
| **S5** | **Check Security** (OWASP Top 10, JWT, cookie, XSS, CSRF, secret leak…). Sửa → `ImproveSecurityDocument.md` | `ImproveSecurityDocument.md` |
| **S6** | **Check coding convention** (ESLint/Prettier/Go fmt/golangci-lint…). Sửa → `ImproveCodingConventionDocument.md` | `ImproveCodingConventionDocument.md` |
| **S7** | **Nén memory** + save báo cáo phase vào `phase-reports/PHASE-XX-output.md`. Phase sau **đọc file này trước** để không phải re-scan source | `phase-reports/PHASE-XX-output.md` |
| **S8** | **Báo cáo cho user**, hỏi OK chưa, có thực hiện phase tiếp theo không | Chat message |

### 0.2 Cấu trúc các file log (tạo 1 lần ở Phase 0)

```
PrivateDatingLevel/
├── BugList.md                              ← Log toàn bộ bug (UT/IT/review)
├── ImproveDocument.md                      ← Log refactor / tối ưu liên-phase
├── ImproveSecurityDocument.md              ← Log mọi vấn đề security đã fix
├── ImproveCodingConventionDocument.md      ← Log violation coding standard
└── phase-reports/
    ├── PHASE-00-output.md
    ├── PHASE-01-output.md
    └── ...
```

#### Schema cột `BugList.md`
| Time | Phase | Loại bug | Tóm tắt | Solution | Status |
|------|-------|----------|---------|----------|--------|
| YYYY-MM-DD HH:mm | PHASE-XX | review / UT / IT / sec / convention | Một dòng mô tả | Cách fix ngắn | open / fixed / wontfix |

#### Schema `ImproveDocument.md` / `ImproveSecurityDocument.md` / `ImproveCodingConventionDocument.md`
| Time | Phase | Đánh giá vấn đề | Phương pháp đối ứng | Status |
|------|-------|-----------------|---------------------|--------|
| YYYY-MM-DD HH:mm | PHASE-XX | … | … | done / pending |

#### Template `phase-reports/PHASE-XX-output.md`
```md
# PHASE-XX Report — <Tên phase>
**Date**: YYYY-MM-DD
**Status**: ✅ Done / ⚠ Partial / ❌ Blocked

## 1. Scope đã làm
- File mới tạo: …
- File sửa: …
- Module/feature hoàn thành: …

## 2. Quyết định kỹ thuật
- …

## 3. Test
- UT: pass X/Y, coverage Z%
- IT: pass X/Y (nếu có)

## 4. Bug & Improve summary
- BugList: thêm N entry (link line)
- ImproveDoc: thêm M entry
- Security: thêm K entry
- Convention: thêm L entry

## 5. API/Schema/Data đã chốt
- Endpoint, contract, key… (cần cho phase sau)

## 6. Cảnh báo cho phase sau
- Phụ thuộc, deprecated, TODO, breaking…

## 7. Snapshot index
- Dependency versions: package.json hash …
- Tag git: phase-XX-done
```

### 0.3 Nguyên tắc memory & context
- **Trước khi bắt đầu phase N**: đọc `phase-reports/PHASE-(N-1)-output.md` (mục 5, 6) — KHÔNG re-scan toàn bộ source.
- **Cuối phase N**: cập nhật `phase-reports/PHASE-N-output.md` đầy đủ 7 mục.
- File `WEB_FRONTEND_DESIGN.md` là **single source of truth** — nếu phase phát hiện cần đổi → cập nhật doc + log vào `ImproveDocument.md`.
- Mỗi phase **tag git** tên `phase-XX-done` để rollback dễ.

### 0.4 Definition of Done (DoD) cho mọi phase
- [ ] S1–S7 hoàn tất, không có bug `open` ở mức `critical`/`high`
- [ ] CI xanh (lint + typecheck + test)
- [ ] `phase-reports/PHASE-XX-output.md` đã commit
- [ ] Tag git `phase-XX-done` đã push
- [ ] User confirm "OK"

---

## Roadmap — 18 Phase

| # | Phase | Loại | Module phụ thuộc | Screens / Output |
|---|-------|------|------------------|------------------|
| **01** | Project Scaffold (Next.js + Tailwind + shadcn) | Infra | — | `src/web/` chạy `pnpm dev` |
| **02** | Tooling, CI, Docker, Log Infrastructure | Infra | 01 | ESLint/Prettier/CI/Docker + 4 file log |
| **03** | Backend Adjustments (SSE, OIDC, WS cookie, dev-login) | Backend | — | Endpoints + `openapi.yaml` |
| **04** | App Shell + Layout + Theme + i18n | Web | 01, 02 | Root + group layouts |
| **05** | Design System (base UI + shared components) | Web | 04 | `components/ui/` + `components/shared/` |
| **06** | Auth Flow (BFF cookie + middleware) | Web | 03, 04 | SCR-01..03 |
| **07** | Verification & Account States | Web | 06 | SCR-04..06 |
| **08** | Profile Setup Wizard | Web | 06 | SCR-07..09 |
| **09** | My Profile + Preview + Avatar Upload | Web | 08 | SCR-10, 12 |
| **10** | Discovery: Suggestions + Search/Filter | Web | 09 | SCR-11, 13 |
| **11** | Friend Requests (send/incoming/sent) | Web | 10 | SCR-14..16 |
| **12** | Friend Rooms List + Chat Text (WebSocket) | Web | 11 | SCR-17, 18 |
| **13** | Icebreakers + Level Progress UI | Web | 12 | SCR-19, 23 |
| **14** | Level Voting & Transitions (Close room) | Web | 12, 13 | SCR-24..27 |
| **15** | Voice Note + Voice Call (WebRTC + SFU mask) | Web | 12 | SCR-20..22 |
| **16** | Level 5: Reveal / Date / Commit / Partnership | Web | 14 | SCR-30..35 |
| **17** | Safety + User Settings | Web | 12 | SCR-28..29, 38..40 |
| **18** | Notifications SSE Realtime + Settings | Web | 04, 12 | SCR-36..37 |
| **19** | Admin Panel (zero-knowledge) | Web | 06, 17 | SCR-41..45 |
| **20** | PWA + Performance + Accessibility | Web | All | Lighthouse > 90, A11y AA |
| **21** | E2E + Security Audit + Production Deploy | Ops | All | Go-live, tag `v2.0.0` |

> **Đếm**: Bảng trên có **21 dòng** vì gồm phase Admin/PWA/Audit (cần thiết). Theo yêu cầu "đẹp hơn 14", lựa chọn **18 phase** = `01 → 18`. Các phase **19/20/21** sẽ gộp về nhánh **POST-RELEASE** (sau MVP). Xem chi tiết bên dưới.

### 18 phase chính (MVP go-live)

| # | Phase | Screens / Output chính |
|---|-------|------------------------|
| **01** | Project Scaffold | `src/web/` skeleton |
| **02** | Tooling + CI + Log Infrastructure | CI xanh, file log |
| **03** | Backend Adjustments | SSE, OIDC, WS cookie, openapi.yaml |
| **04** | App Shell + Layout + Theme + i18n | Khung sườn |
| **05** | Design System (UI base) | Components dùng chung |
| **06** | Auth Flow | SCR-01..03 |
| **07** | Verification & Account States | SCR-04..06 |
| **08** | Profile Setup Wizard | SCR-07..09 |
| **09** | My Profile + Preview + Avatar | SCR-10, 12 |
| **10** | Discovery + Filter | SCR-11, 13 |
| **11** | Friend Requests | SCR-14..16 |
| **12** | Friend Rooms + Chat Text | SCR-17, 18 |
| **13** | Icebreakers + Level Progress | SCR-19, 23 |
| **14** | Level Voting & Transitions | SCR-24..27 |
| **15** | Voice (Note + Masked Call) | SCR-20..22 |
| **16** | Level 5 (Reveal/Date/Commit) | SCR-30..35 |
| **17** | Safety + Settings + Notifications + Admin | SCR-28, 29, 36..45 *(gom các module phụ trợ)* |
| **18** | PWA + Performance + Security Audit + Production | Go-live `v2.0.0` |

> **Lưu ý**: Phase 17 gom Safety+Settings+Notifications+Admin để giữ tổng đúng 18. Nếu thấy phase 17 quá lớn, ta sẽ tách trong lúc thực hiện và đánh số 17a/17b/17c (vẫn coi là 1 phase logic, 3 sub-phase tracking).

---

## PHASE-01 — Project Scaffold

**Mục tiêu**: Có `src/web/` chạy được `pnpm dev` với Next.js 14 + Tailwind + shadcn cài sẵn.

### S1 — Implement
- [ ] `pnpm create next-app@latest src/web --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"`
- [ ] Cài deps runtime: `zustand`, `@tanstack/react-query`, `@tanstack/react-query-devtools`, `ky`, `react-hook-form`, `zod`, `@hookform/resolvers`, `lucide-react`, `framer-motion`, `next-intl`, `sonner`, `date-fns`, `clsx`, `class-variance-authority`, `tailwind-merge`
- [ ] `pnpm dlx shadcn-ui@latest init` (style: New York, base: neutral, dark mode default)
- [ ] Add `tailwind.config.ts` với CSS vars + brand `#7c6aef`
- [ ] Tạo `next.config.mjs` với CSP/security headers stub
- [ ] `src/app/page.tsx` placeholder "Hello PrivateLevelUp v2"
- [ ] `src/app/globals.css` import shadcn theme
- [ ] Verify `pnpm dev` mở `http://localhost:3000` thành công

### S4 — UT
- [ ] Smoke test: 1 unit test render placeholder page

### S5 — Security
- CSP header skeleton có sẵn
- `productionBrowserSourceMaps: false`

### S6 — Convention
- ESLint config + Prettier + `prettier-plugin-tailwindcss`

### S7 — Output
- `phase-reports/PHASE-01-output.md`: snapshot `package.json`, version Next.js đang dùng

---

## PHASE-02 — Tooling, CI, Docker, Log Infrastructure

**Mục tiêu**: CI/CD xanh, Docker build OK, các file log đã sẵn sàng cho phase sau.

### S1 — Implement
- [ ] Tạo 4 file log root: `BugList.md`, `ImproveDocument.md`, `ImproveSecurityDocument.md`, `ImproveCodingConventionDocument.md` (với header + bảng schema theo §0.2)
- [ ] Tạo thư mục `phase-reports/` + `phase-reports/_template.md`
- [ ] Husky + lint-staged: `eslint --fix` + `prettier --write` + `tsc --noEmit` on commit
- [ ] Vitest + Testing Library config + 1 sample test
- [ ] Playwright config + 1 sample E2E test (ping localhost:3000)
- [ ] GitHub Actions `.github/workflows/web-ci.yml`: `pnpm install --frozen-lockfile` → lint → typecheck → test → build
- [ ] Dockerfile multi-stage cho web (`node:20-alpine` build → runtime)
- [ ] Sửa `src/docker-compose.yml`: thêm service `web` (port 3000, env, depends_on nginx)
- [ ] Sửa `src/nginx/nginx.conf`: thêm `upstream web { server web:3000; }` + location `/` proxy tới web
- [ ] `Makefile` thêm targets: `web-dev`, `web-build`, `web-lint`, `web-test`, `web-typecheck`, `web-docker`
- [ ] `src/web/.env.example` đầy đủ keys

### S2..S7 (theo quy ước 0.1)

### S7 — Output
- Snapshot CI run pass; tag `phase-02-done`

---

## PHASE-03 — Backend Adjustments cho Web

**Mục tiêu**: Backend Go sẵn sàng phục vụ web (SSE, cookie auth, dev login). Đây là phase backend duy nhất trước khi vào FE; mọi điều chỉnh API về sau cố gắng hạn chế.

### S1 — Implement
- [ ] `room-svc`: `GET /api/v1/sse/notifications` (Fiber SSE, Redis Pub/Sub subscribe, heartbeat 25s)
- [ ] `room-svc` WS upgrade: chấp nhận thêm cookie `pld_session` (ngoài `?token=`)
- [ ] `auth-svc`: `OIDC_REDIRECT_URIS` allowlist
- [ ] `auth-svc`: `POST /api/v1/auth/oidc/exchange` (code + code_verifier → JWT + refresh)
- [ ] `auth-svc`: `POST /api/v1/auth/refresh` (rotate refresh, reuse detection)
- [ ] `auth-svc`: `POST /api/v1/auth/dev-login` (gated by `APP_ENV=dev`)
- [ ] CORS allowlist Nginx cho `http://localhost:3000` (chỉ dev)
- [ ] OpenAPI/Swagger spec → `src/openapi.yaml` (toàn bộ public endpoint)
- [ ] Unit tests Go cho 4 endpoint mới + middleware

### S4 — IT
- [ ] SSE round-trip <200ms
- [ ] Refresh token rotation + reuse detection
- [ ] Dev-login bị reject khi `APP_ENV=production`
- [ ] WS auth qua cookie

### S5 — Security
- Refresh token reuse → revoke entire family
- SSE endpoint phải check JWT
- Dev-login fail-closed nếu env config sai
- OIDC redirect URI strict validation

### S7 — Output
- Lưu `openapi.yaml` snapshot vào `phase-reports/PHASE-03-output.md`
- Cảnh báo phase sau: dùng `openapi-typescript` để generate types

---

## PHASE-04 — App Shell + Layout + Theme + i18n

**Mục tiêu**: Khung sườn Next.js sẵn sàng cho mọi page (chưa bind data thật).

### S1 — Implement
- [ ] `src/app/layout.tsx` root: providers (TanStack Query, ThemeProvider, NextIntlProvider, Toaster), font, metadata, CSP headers
- [ ] `src/app/(public)/layout.tsx`: centered card layout
- [ ] `src/app/(app)/layout.tsx`: AppShell (sidebar desktop + bottom nav mobile + topbar)
- [ ] `src/app/(admin)/layout.tsx`: skeleton (chưa có guard)
- [ ] `src/middleware.ts`: skeleton (chưa có auth check, sẽ hoàn thiện Phase 06)
- [ ] Theme dark default + toggle (Zustand `uiStore.theme`, persist localStorage)
- [ ] i18n: `next-intl` với `vi.json` (mặc định) + `en.json` skeleton
- [ ] Layout components: `Sidebar`, `Topbar`, `BottomNav` (responsive `md:hidden`)
- [ ] Generate `src/types/api.d.ts` từ `openapi.yaml` (Phase 03) qua `openapi-typescript`
- [ ] API client: `lib/api/client.ts` (ky instance + auth hook + retry)
- [ ] WebSocket manager skeleton: `lib/ws/manager.ts`
- [ ] SSE hook skeleton: `hooks/use-sse.ts`
- [ ] Demo page `/playground` để verify layout

### S4 — UT
- AppShell render mobile/desktop
- Theme toggle persist
- i18n switch language

### S5 — Security
- CSP strict, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`

---

## PHASE-05 — Design System (Base UI + Shared Components)

**Mục tiêu**: Bộ component dùng chung sẵn sàng để các phase sau lắp ráp.

### S1 — Implement
- [ ] shadcn add: `button input card dialog sheet dropdown-menu avatar badge skeleton tabs form select textarea checkbox radio-group switch toast separator scroll-area popover tooltip alert-dialog`
- [ ] Spinner (lucide Loader2 wrapper)
- [ ] `components/shared/EmptyState`, `ErrorBoundary`, `PageHeader`, `LoadingPage`, `ConfirmDialog`, `Stepper`, `InfiniteScroll`
- [ ] `components/shared/Avatar` wrapper (PII-safe: never show email/real name)
- [ ] Form patterns: zod-driven `useForm` factory + `<FormField>` shadcn
- [ ] Storybook hoặc trang `/playground` showcase mọi component
- [ ] Design tokens (color, spacing, radius) export cho native sau này dùng lại

### S4 — UT
- Snapshot test tất cả primitives
- A11y test (jest-axe) cho Dialog, Form, Button

### S6 — Convention
- Naming: PascalCase component, `kebab-case.tsx` file (Next.js convention)
- Tất cả component có TypeScript types xuất ra

---

## PHASE-06 — Auth Flow (BFF cookie + middleware)

**Mục tiêu**: Login OIDC/PKCE end-to-end, middleware bảo vệ route, splash + sign-in page hoạt động.

### S1 — Implement
- [ ] `app/api/auth/callback/route.ts`: nhận code → exchange → set httpOnly cookie `pld_session` + `pld_refresh`
- [ ] `app/api/auth/refresh/route.ts`
- [ ] `app/api/auth/logout/route.ts`
- [ ] `app/api/auth/dev-login/route.ts` (chỉ `NODE_ENV=development`)
- [ ] `middleware.ts`: hoàn thiện check cookie + redirect logic (theo §4 WEB_FRONTEND_DESIGN)
- [ ] SCR-01 Splash (`/`)
- [ ] SCR-02 Onboarding Walkthrough (`/onboarding`)
- [ ] SCR-03 SSO Sign-in (`/sign-in`) — button "Sign in with Company SSO" + dev-login button (dev only)
- [ ] Zustand `authStore` (mirror cookie cho UI; không chứa token)
- [ ] React Query `useSession()` hook

### S4 — IT (lần đầu)
- E2E Playwright: dev-login → /home redirect
- Logout → cookie cleared → /sign-in
- Token expired → auto refresh transparent

### S5 — Security
- Cookie flags: `HttpOnly; Secure (prod); SameSite=Lax; Path=/`
- PKCE verifier ở cookie tạm `pld_pkce` (5 phút TTL), xóa sau callback
- CSRF double-submit token cho mutation routes
- Test: gọi protected API mà không cookie → 401

---

## PHASE-07 — Verification & Account States

**Mục tiêu**: 3 màn xử lý trạng thái tài khoản đặc biệt.

### S1 — Implement
- [ ] SCR-04 Verification Status (`/verification`) — pending/verified/failed
- [ ] SCR-05 ReVerify Prompt (`/verification/reverify`) — đến hạn 180 ngày
- [ ] SCR-06 Account Deactivated (`/account/deactivated`)
- [ ] Middleware bổ sung: state-based redirect (`pending` → /verification, `deactivated` → /account/deactivated)

### S4 — IT
- IT identity-svc: simulate verification success → redirect /home
- IT: simulate `next_verification_due_at < now` → ép /verification/reverify

---

## PHASE-08 — Profile Setup Wizard

**Mục tiêu**: User mới hoàn tất 3 bước setup profile.

### S1 — Implement
- [ ] SCR-07 Step1 Basic (nickname duy nhất, gender — locked nếu HR có, age bucket)
- [ ] SCR-08 Step2 Interests + Values (multi-select chips)
- [ ] SCR-09 Step3 Preferences + Deal-breakers
- [ ] Stepper UI + draft save (Zustand) — back/forward không mất data
- [ ] Form validation zod
- [ ] Middleware redirect: profile incomplete → ép `/profile/setup/1`

### S4 — IT
- IT profile-svc: tạo → fetch → completeness 100%
- Validate `gender_locked` enforcement (HR có gender → BE reject change)
- Validate nickname uniqueness + cooldown 30 ngày

### S5 — Security
- Client PII pre-filter (regex phone/email) cho nickname/bio + server vẫn là gate cuối

---

## PHASE-09 — My Profile + Preview + Avatar Upload

**Mục tiêu**: Xem/sửa profile mình, xem profile người khác, upload avatar.

### S1 — Implement
- [ ] SCR-10 My Profile (`/profile/me`) view + edit nickname/bio/interests
- [ ] SCR-12 Profile Preview (`/profile/[id]`)
- [ ] Avatar selector: preset (gallery) hoặc custom upload
- [ ] Upload component: drag-drop, crop (react-easy-crop), validation MIME + size
- [ ] Multipart upload → profile-svc → MinIO
- [ ] Optimistic update + rollback nếu upload fail

### S5 — Security
- File size cap (5MB)
- MIME whitelist (jpeg/png/webp) + magic byte check server-side
- Strip EXIF (location data) trước khi lưu

---

## PHASE-10 — Discovery: Suggestions + Search/Filter

**Mục tiêu**: Home với AI suggestions + filter.

### S1 — Implement
- [ ] SCR-11 Home (`/home`) — suggestion deck
- [ ] Swipe deck với framer-motion (drag, threshold, animation slide-out)
- [ ] Like / Skip / Profile-tap actions
- [ ] SCR-13 Search/Filter (sheet/drawer) — age range, gender, interests, deal-breaker exclude
- [ ] Pull-to-refresh (mobile) / button (desktop)
- [ ] Empty state ("Hết suggestion mới, quay lại sau")
- [ ] React Query keys chuẩn theo §5 doc

### S4 — IT
- IT matching-svc: get → like → skip → re-fetch không trùng
- Filter apply → BE trả đúng subset
- Cache TTL 5 phút Redis hoạt động

---

## PHASE-11 — Friend Requests

**Mục tiêu**: Gửi/nhận/hủy lời mời.

### S1 — Implement
- [ ] SCR-14 Send Request Dialog (intro message + PII filter preview)
- [ ] SCR-15 Incoming Requests (`/requests/incoming`) — accept/decline
- [ ] SCR-16 Sent Requests (`/requests/sent`) — cancel
- [ ] Optimistic update + rollback
- [ ] Badge "incoming requests" ở topbar

### S4 — IT
- IT room-svc: send → receiver thấy → accept → friend_room created
- Validate weekly limit 15/tuần
- Validate max 5 active friends
- Validate self-request bị block

---

## PHASE-12 — Friend Rooms List + Chat Text (WebSocket)

**Mục tiêu**: 2 user accept → vào chat realtime.

### S1 — Implement
- [ ] SCR-17 Rooms list (`/rooms`) — sort by last_message, unread badge
- [ ] SCR-18 Chat room (`/rooms/[roomId]`) — message list virtualized (react-virtuoso), composer, typing indicator, presence
- [ ] WebSocket hook hoàn thiện: connect, reconnect (exponential backoff), heartbeat 30s
- [ ] Zustand `chatStore` (draft, typing, unread per room)
- [ ] Optimistic message send với pending state + retry

### S4 — IT
- 2 browser → message round-trip realtime
- Reconnect WS sau mất mạng
- PII filter: gõ "0901234567" → server flag, UI cảnh báo

### S5 — Security
- WS auth qua cookie
- Client rate limit (5 msg/s) + UI throttle composer
- XSS: text-only render, không innerHTML

---

## PHASE-13 — Icebreakers + Level Progress UI

**Mục tiêu**: UI thúc đẩy chat và hiển thị tiến độ level.

### S1 — Implement
- [ ] SCR-19 Icebreaker Panel (drawer trong chat) — chỉ L1-L2, fetch từ `icebreaker_questions`
- [ ] SCR-23 Level Progress banner trong chat (progress bar + days remaining + nút "Vote khi đến hạn")
- [ ] System message types: "icebreaker_answered", "level_up_pending"
- [ ] Tooltip giải thích từng level

### S4 — IT
- Icebreaker answer → tạo `icebreaker_answer` message type
- Banner ẩn ở L3+ (hết icebreaker)

---

## PHASE-14 — Level Voting & Transitions

**Mục tiêu**: 2-way vote progress level, close room.

### S1 — Implement
- [ ] SCR-24 Vote form (continue/stop + private rating 1-5 + checklist)
- [ ] SCR-25 Level Result Reveal (mutual continue → level up animation + confetti)
- [ ] SCR-26 Vote Stop Confirm dialog (warning irreversible)
- [ ] SCR-27 Room Closed (`/rooms/[roomId]/closed`) — lý do, tùy chọn block
- [ ] React Query invalidate `['room', roomId]` khi level thay đổi
- [ ] Animation level-up (framer-motion + canvas-confetti)

### S4 — IT
- 2 user vote continue → level up
- 1 user vote stop → close room
- Vote private không leak (snapshot test API response không có vote của partner)
- L5 không có button vote (đặc biệt)

---

## PHASE-15 — Voice (Note + Masked Call)

**Mục tiêu**: Voice note (L2+), voice call masked (L3+).

### S1 — Implement
- [ ] SCR-20 Voice Note recorder dialog (MediaRecorder API → blob → upload MinIO)
- [ ] Voice note bubble trong chat (waveform + play button)
- [ ] SCR-21 Voice Call screen (incoming/outgoing UI, ringing state)
- [ ] SCR-22 In-Call UI (mute, end, mask indicator, duration timer)
- [ ] WebRTC signaling qua WS (SDP offer/answer, ICE candidates)
- [ ] Mediasoup SFU client integration (server-side pitch shift)
- [ ] Permission handling: getUserMedia error states (denied/no-device/in-use)
- [ ] Browser compat: Safari quirks WebRTC

### S4 — IT
- 2 browser call → audio chạy, pitch verify bằng analyser
- Bypass test: client tắt mask → SFU vẫn enforce
- Voice note upload + playback

### S5 — Security
- Không lưu audio (chỉ metadata `voice_sessions`)
- TURN fallback nếu cần (không P2P trực tiếp)
- Voice note encrypted at rest

---

## PHASE-16 — Level 5: Reveal / Date / Commit / Partnership

**Mục tiêu**: Mutual-consent flow cho L5, tạo partnership.

### S1 — Implement
- [ ] SCR-30 Reveal Request dialog
- [ ] SCR-31 Mutual Reveal Result (`/rooms/[roomId]/reveal`) — gradual reveal fields
- [ ] SCR-32 Schedule Date dialog (anonymous: venue type + time slot)
- [ ] SCR-33 Commit Request dialog (warning irreversible)
- [ ] SCR-34 Partnership Confirmed (`/partnership`)
- [ ] SCR-35 Partner Unavailable dialog (neutral message khi partner deactivate)

### S4 — IT
- Reveal: A request → B accept → cả 2 thấy data
- Commit: 2-way commit → partnership created → các friend_rooms khác auto-close
- Cancel reveal trước accept → expires

---

## PHASE-17 — Safety + Settings + Notifications + Admin (Combined)

**Mục tiêu**: Hoàn tất các module phụ trợ trước khi go-live. **Phase này lớn**, tracking thành 3 sub-phase 17a/17b/17c.

### 17a — Safety + User Settings (SCR-28..29, 38..40)
- [ ] SCR-28 Block User dialog (confirm 2 lần)
- [ ] SCR-29 Report User (`/rooms/[roomId]/report`) — form + attach context message
- [ ] SCR-38 Settings main (`/settings`)
- [ ] SCR-39 Vacation mode toggle (`/settings/vacation`)
- [ ] SCR-40 Account & Privacy (`/settings/account`) — delete/deactivate/change nickname

### 17b — Notifications SSE Realtime (SCR-36..37)
- [ ] `app/api/sse/notifications/route.ts` proxy → room-svc SSE (Phase 03)
- [ ] `useSSE` hook hoàn thiện (auto-reconnect, parse event types, BroadcastChannel multi-tab)
- [ ] SCR-36 Notifications list (`/notifications`) — read/unread filter, mark all read
- [ ] SCR-37 Notification Settings (`/settings/notifications`) per-type push/in-app
- [ ] Badge count realtime ở topbar/sidebar
- [ ] Toast popup cho event quan trọng

### 17c — Admin Panel (SCR-41..45)
- [ ] `(admin)` route group + middleware check `is_admin` claim
- [ ] SCR-41 Admin Sign-in (`/admin/sign-in`)
- [ ] SCR-42 Admin Dashboard (`/admin`) — KPI cards
- [ ] SCR-43 Reports Queue (`/admin/reports`) — TanStack Table + filter + assign + resolve
- [ ] SCR-44 User Detail (`/admin/users/[id]`) — timeline, strikes, suspend/unsuspend (KHÔNG hiển thị PII)
- [ ] SCR-45 Audit Log (`/admin/audit`)

### S4 — IT
- Block → suggestion không hiện lại + chat đóng
- Report rate limit 10/tuần
- Delete account → re-auth SSO
- SSE event trigger BE → web nhận <200ms
- Admin: snapshot test response không chứa email/phone (zero-knowledge)

### S5 — Security
- Block irreversible — confirm 2 lần
- Admin actions: audit log immutable server-side
- Zero-knowledge enforcement test

---

## PHASE-18 — PWA + Performance + Security Audit + Production Deploy

**Mục tiêu**: Sẵn sàng production, go-live `v2.0.0`.

### 18a — PWA + Performance + A11y
- [ ] `manifest.json` + icons (192, 512, maskable)
- [ ] Service Worker (Workbox): NetworkFirst cho API, StaleWhileRevalidate cho assets, offline shell
- [ ] Web Push API setup
- [ ] Performance: code-split per route, lazy-load heavy (chat virtualized, voice call), preload font, defer non-critical CSS
- [ ] `next/image` tối ưu hóa toàn bộ
- [ ] A11y audit: aria-labels, focus management, keyboard nav, screen reader test
- [ ] Lighthouse CI in GitHub Actions

### 18b — Security Audit
- [ ] OWASP Top 10 checklist
- [ ] ZAP baseline scan
- [ ] `npm audit` + `pnpm audit` zero high/critical
- [ ] gitleaks scan
- [ ] Pen-test: CSRF, XSS, IDOR, SSRF, auth bypass
- [ ] Tất cả entry `ImproveSecurityDocument.md` đã `done`

### 18c — Production Deploy
- [ ] Production env: Nginx HTTPS (Let's Encrypt), CSP report-only → enforce
- [ ] Monitoring: Sentry frontend + Prometheus/Grafana web metrics + Loki log
- [ ] Backup & DR doc
- [ ] Runbook: rollback, incident response
- [ ] Load test (k6) cho SSE + WS scaling
- [ ] Final go-live checklist + sign-off
- [ ] Tag git `v2.0.0` + production deploy

### Exit criteria
- Lighthouse mobile: Perf > 90, A11y > 95, Best Practices > 95, SEO > 90
- 0 high/critical CVE
- E2E suite pass
- Stakeholder sign-off

---

## Tổng kết

- **18 phase** (`PHASE-01` → `PHASE-18`), mỗi phase độc lập, có DoD rõ ràng.
- **Mỗi phase 8 step** (S1–S7 + S8 báo cáo).
- **4 file log + thư mục `phase-reports/`** xuyên suốt.
- **Tag git mỗi phase** để rollback an toàn.
- **Phase tiếp theo chỉ đọc `PHASE-(N-1)-output.md`** để tiết kiệm context.
- **Phase 17 & 18 có sub-phase (a/b/c)** để chia nhỏ khi thực hiện, vẫn đếm là 1 phase logic.

---

**Sẵn sàng bắt đầu PHASE-01 (Project Scaffold)?** Reply `OK PHASE-01` hoặc nêu điều chỉnh.
