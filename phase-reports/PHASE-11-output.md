# PHASE-11 Report — Friend Requests
**Date**: 2026-05-01
**Status**: ✅ Done

## 1. Scope đã làm

**BFF (`app/api/rooms/friend-requests/*`)** — 6 route mới, đều có session-cookie guard, regex id-validation và backend error passthrough:
- POST [/api/rooms/friend-requests](../src/web/src/app/api/rooms/friend-requests/route.ts) — gửi (validate `receiver_id` regex + `intro_message` ≤ 280).
- GET [/api/rooms/friend-requests/incoming](../src/web/src/app/api/rooms/friend-requests/incoming/route.ts).
- GET [/api/rooms/friend-requests/sent](../src/web/src/app/api/rooms/friend-requests/sent/route.ts).
- PUT [/api/rooms/friend-requests/[id]/accept](../src/web/src/app/api/rooms/friend-requests/[id]/accept/route.ts).
- PUT [/api/rooms/friend-requests/[id]/decline](../src/web/src/app/api/rooms/friend-requests/[id]/decline/route.ts).
- DELETE [/api/rooms/friend-requests/[id]/route.ts](../src/web/src/app/api/rooms/friend-requests/[id]/route.ts) — cancel.

**Hook**: [use-friend-requests.ts](../src/web/src/hooks/use-friend-requests.ts) — queries (incoming/sent/count) + 4 mutations (send/accept/decline/cancel) với optimistic remove + rollback theo template PHASE-10.

**UI**:
- SCR-14 [SendRequestDialog](../src/web/src/components/shared/send-request-dialog.tsx) — modal có Textarea (counter 280), zod + PII filter, toast success/error. Wired vào header [/profile/[id]](../src/web/src/app/(app)/profile/[id]/page.tsx).
- SCR-15 [/requests/incoming](../src/web/src/app/(app)/requests/incoming/page.tsx) — list cards (Avatar, intro, relative time), nút Chấp nhận / Từ chối / Xem hồ sơ.
- SCR-16 [/requests/sent](../src/web/src/app/(app)/requests/sent/page.tsx) — list cards với trạng thái + nút Hủy.
- [requests/layout.tsx](../src/web/src/app/(app)/requests/layout.tsx) — Tabs (Đến / Đã gửi) với badge count live.
- [IncomingRequestsBadge](../src/web/src/components/layout/incoming-requests-badge.tsx) — pill ở Topbar link tới `/requests/incoming` + badge `count`.
- Nav: thay tab `Matches` (Sparkles) bằng `Lời mời` (UserPlus) → `/requests/incoming` (Discovery vẫn ở `/home`).

## 2. Gates
| Gate | Kết quả |
|------|--------|
| `pnpm typecheck` | ✅ no errors |
| `pnpm lint` | ✅ 0 warnings (sau fix `Sparkles` unused + import-order) |
| `pnpm exec vitest run` | ✅ **42/42** (13 files) — thêm `send-request-dialog.test.tsx` |
| `pnpm build` | ✅ **36 routes**, middleware 26.9 kB, `/requests/incoming` 3.66 kB · `/requests/sent` 3.42 kB · `/profile/[id]` 3.78 kB (tăng nhẹ vì SendRequestDialog) |

## 3. Security highlights (S5)
- Regex whitelist `^[A-Za-z0-9_-]{6,64}$` cho mọi `request_id`/`receiver_id` (OWASP A03).
- `intro_message` capped 280 ký tự + PII filter (email/phone/url) ở cả Zod FE và BFF route.
- Optimistic mutations giữ snapshot prev → rollback khi server lỗi (OWASP A04 race).
- Fix double-AppShell ở `/home` (PHASE-10 bug) — DOM trùng + 2 lần fetch badge.
- Chi tiết → [ImproveSecurityDocument.md](../ImproveSecurityDocument.md) (3 entry mới).

## 4. Bug & Convention
- 2 bug fixed (double AppShell, `Card as=li` polymorphic). Chi tiết → [BugList.md](../BugList.md).
- 3 convention chốt: nội-page không wrap AppShell · template hook send/optimistic chuẩn · tabs share-cache. Chi tiết → [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md).
- 3 doc gap: SCR-14/16 stub, spec method (POST vs PUT), real-time chưa wire (defer PHASE-12). Chi tiết → [ImproveDocument.md](../ImproveDocument.md).

## 5. Files thay đổi
- **Mới**: 12 file (6 BFF, 1 hook, 1 dialog, 3 page, 1 layout, 1 badge, 1 test).
- **Sửa**: `nav-items.ts`, `topbar.tsx`, `home/page.tsx`, `profile/[id]/page.tsx`, `sidebar.test.tsx`, `i18n/messages/{vi,en}.json`.

## 6. Việc chưa làm (handoff PHASE-12+)
- Real-time push qua SSE/WebSocket (room-svc đã có `/ws` + `/sse/notifications`) — wire ở PHASE-12 + invalidate `["rooms","friend-requests","incoming"]`.
- Tab Matches/Sparkles: route `/matches` không còn nav-item (Discovery dùng `/home`); xoá hoàn toàn key `matches` ở PHASE-18b cleanup.
- Mark-as-read endpoint (SCR-15 spec mention `PATCH /mark-read`) — backend chưa có → defer.
- Pagination (>10 requests) — backend hiện trả full list; nếu cần infinite scroll → PHASE-18a.
- IT room-svc local chưa chạy được (Go missing); test smoke khi PHASE-13 lên.
