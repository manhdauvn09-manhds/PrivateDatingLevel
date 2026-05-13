# PHASE-12 Report — Friend Rooms List + Chat Text (WebSocket)
**Date**: 2026-05-01
**Status**: ✅ Done

## 1. Scope đã làm

**BFF (`app/api/rooms/friend-rooms/*`)** — 3 route mới, regex `room_id` + session-cookie guard + backend error passthrough:
- GET [/api/rooms/friend-rooms](../src/web/src/app/api/rooms/friend-rooms/route.ts) — list active rooms.
- GET [/api/rooms/friend-rooms/[id]](../src/web/src/app/api/rooms/friend-rooms/[id]/route.ts) — chi tiết phòng.
- GET/POST [/api/rooms/friend-rooms/[id]/messages](../src/web/src/app/api/rooms/friend-rooms/[id]/messages/route.ts) — list (limit ≤ 100) + send (content ≤ 2000, content_type whitelist).

**Hooks**:
- [use-room-ws.ts](../src/web/src/hooks/use-room-ws.ts) — WebSocket client với exponential backoff `[1,2,5,10,30]s`, cancelled-flag, handler ref. URL via `NEXT_PUBLIC_BACKEND_WS_URL` (fallback same-origin `/ws`).
- [use-rooms.ts](../src/web/src/hooks/use-rooms.ts) — `useFriendRooms` / `useFriendRoom` / `useRoomMessages` / `useSendMessage` (optimistic add với `tmp_` id + rollback). Helper `appendIncomingMessage` cho WS push.

**Stores**:
- [chat-draft-store.ts](../src/web/src/stores/chat-draft-store.ts) — Zustand persist `pld_chat_drafts` (per-roomId draft). 2 test cases.

**UI**:
- SCR-17 [/rooms](../src/web/src/app/(app)/rooms/page.tsx) — list cards (Avatar, partner_nickname, level badge, unread destructive badge, click → `/rooms/[id]`).
- SCR-18 [/rooms/[roomId]](../src/web/src/app/(app)/rooms/[roomId]/page.tsx) — chat đầy đủ: header (avatar + level), message list (text-only render — XSS-safe), composer (Enter to send, Shift+Enter newline, char limit, soft rate-limit 5/1s), WS auto-append, auto-scroll.

## 2. Gates
| Gate | Kết quả |
|------|--------|
| `pnpm typecheck` | ✅ no errors (sau fix WsMessage type export + FriendRoomEntity export path) |
| `pnpm lint` | ✅ 0 warnings |
| `pnpm exec vitest run` | ✅ **46/46** (15 files) — thêm `use-room-ws.test.ts` (2) + `chat-draft-store.test.ts` (2) |
| `pnpm build` | ✅ **41 routes**, middleware 26.9 kB, `/rooms` 3.72 kB, `/rooms/[roomId]` 7.36 kB |

## 3. Security highlights (S5)
- **WS auth**: dùng cookie `pld_session` same-origin (browser tự gửi); cross-origin dev qua `NEXT_PUBLIC_BACKEND_WS_URL`. KHÔNG gửi token qua URL query (token sẽ bị log proxy).
- **XSS**: chat-render dùng React text node + `whitespace-pre-wrap`; comment trong page enforce KHÔNG `dangerouslySetInnerHTML`.
- **DoS**: client soft rate-limit 5 send/1s (sliding window) + content cap 2000 ký tự + backend là source-of-truth.
- **Path traversal**: `room_id` regex `^[A-Za-z0-9_-]{6,64}$` + `encodeURIComponent` ở mọi BFF route.
- Chi tiết → [ImproveSecurityDocument.md](../ImproveSecurityDocument.md) (4 entry mới).

## 4. Bug & Convention
- 2 typecheck bug fixed (WsMessage inference, FriendRoomEntity re-export). Chi tiết → [BugList.md](../BugList.md).
- 3 convention chốt: WS exponential backoff template · cascading query keys · optimistic `tmp_` id pattern. Chi tiết → [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md).
- 4 doc gap: react-virtuoso defer · typing/presence chưa wire · backend `unread_count` TODO · env doc bổ sung. Chi tiết → [ImproveDocument.md](../ImproveDocument.md).

## 5. Files thay đổi
- **Mới**: 8 file (3 BFF route, 2 hook, 1 store, 2 page, 2 test).
- **Sửa**: không (trừ tự-fix import order).

## 6. Việc chưa làm (handoff PHASE-13+)
- Message list virtualization (react-virtuoso) — defer PHASE-18a.
- Typing indicator + presence dot (FE đã nhận `friend_online`/`friend_offline` qua WS, chưa render).
- `unread_count` backend hardcode 0 — chờ backend.
- Real-time invalidation cho friend-requests qua WS `request_received` (PHASE-11) — wire ở PHASE-13 cùng presence.
- Mark-as-read cho messages — chờ backend.
- Icebreakers + Level Progress UI (PHASE-13).
- IT 2-browser round-trip cần room-svc chạy local (Go missing).
