# PHASE-14 Output — Level Voting & Transitions

> Phạm vi: SCR-24 (Vote form) · SCR-25 (Level-up reveal) · SCR-26 (Stop confirm) · SCR-27 (Room closed).

## Phạm vi
- BFF route POST `/api/rooms/friend-rooms/[id]/vote` + DELETE `/api/rooms/friend-rooms/[id]` proxy tới room-svc.
- Hooks `useSubmitVote()` và `useCloseRoom()` trong [use-rooms.ts](src/web/src/hooks/use-rooms.ts).
- VoteDialog với radio continue/stop, slider 1–5, checklist 5 mục, ghi chú riêng (tối đa 500).
- StopConfirmDialog 2-step xác nhận trước khi gửi `vote=stop`.
- LevelUpReveal overlay (framer-motion) khi nhận WS `level_up`.
- Closed page `/rooms/[roomId]/closed` (SCR-27) hiển thị lý do đóng.
- Chat page xử lý 3 loại WS event: `new_message` / `level_up` / `room_closed` và tự redirect khi `status === "closed"`.

## Cổng kiểm thử
- `pnpm typecheck` ✅
- `pnpm lint` ✅ (0 warning)
- `pnpm exec vitest run` ✅ — **53/53** tests, **18 files** (+2 từ PHASE-13).
- `pnpm build` ✅ — **43 routes**, `/rooms/[roomId]` 12.2 kB (was 8.21), `/rooms/[roomId]/closed` 4.81 kB, middleware 26.9 kB.

## Files mới / sửa
- [src/web/src/app/api/rooms/friend-rooms/[id]/vote/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/vote/route.ts) — POST vote (zod schema `VoteRequest`).
- [src/web/src/app/api/rooms/friend-rooms/[id]/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/route.ts) — thêm DELETE handler.
- [src/web/src/app/api/rooms/friend-rooms/route.ts](src/web/src/app/api/rooms/friend-rooms/route.ts) — `FriendRoomEntity.close_reason?`.
- [src/web/src/hooks/use-rooms.ts](src/web/src/hooks/use-rooms.ts) — thêm `VotePayload`, `useSubmitVote()`, `useCloseRoom()`.
- [src/web/src/components/shared/vote-dialog.tsx](src/web/src/components/shared/vote-dialog.tsx) — SCR-24.
- [src/web/src/components/shared/stop-confirm-dialog.tsx](src/web/src/components/shared/stop-confirm-dialog.tsx) — SCR-26.
- [src/web/src/components/shared/stop-confirm-dialog.test.tsx](src/web/src/components/shared/stop-confirm-dialog.test.tsx) — 2 test.
- [src/web/src/components/shared/level-up-reveal.tsx](src/web/src/components/shared/level-up-reveal.tsx) — SCR-25.
- [src/web/src/app/(app)/rooms/[roomId]/closed/page.tsx](src/web/src/app/(app)/rooms/[roomId]/closed/page.tsx) — SCR-27.
- [src/web/src/app/(app)/rooms/[roomId]/page.tsx](src/web/src/app/(app)/rooms/[roomId]/page.tsx) — wire VoteDialog + LevelUpReveal + WS branches + status redirect.

## Bảo mật
- A04 Insecure Design: kết quả vote (level-up / close) tính server-side trong `processVotes()`; FE chỉ gửi vote — không thể tự nâng cấp.
- A03 Injection: `private_notes` capped 500 ký tự bằng zod ở BFF + `maxLength` ở textarea; `vote` enum, `compatibility_rating` int 1–5.
- A01 BAC: backend `WHERE user_a_id = ? OR user_b_id = ?` cho cả vote/close → cross-room close không xảy ra; BFF chỉ pass-through bearer.

## Bug & Convention
- BugList: 2 mục (`EmptyState icon` là Component class, `import/order` blank line).
- Convention: tách `StopConfirmDialog` reusable; switch theo `msg.type` trong WS callback; LevelUpReveal auto-dismiss 6s.
- Document: dùng framer-motion thay canvas-confetti tránh deps; chk_* mapping 3-state; `room_closed` payload chưa được BE document chi tiết.

## Việc chưa làm (defer)
- Snapshot test API trả về vote không leak partner — cần backend mock hoặc IT (đẩy sang phase test integration).
- Push notification "đối phương đã vote" — chờ PHASE-17b SSE/notifications.
- Animation confetti phong phú (canvas-confetti) — defer.
- Block partner ngay trên closed page — sẽ làm PHASE-17a (SCR-28).
