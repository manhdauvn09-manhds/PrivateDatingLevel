# PHASE-13 Output — Icebreakers & Level Progress UI

> Phạm vi: SCR-19 (Icebreaker Panel) + SCR-23 (Level Progress Banner) — gắn trực tiếp vào chat room SCR-18.

## Phạm vi
- Banner cấp độ với progress bar, ngày trôi qua / yêu cầu, nút **Vote nâng cấp** khi đủ điều kiện và level < 5.
- Icebreaker drawer (Dialog) hiện 4 câu ngẫu nhiên từ bank tĩnh, có nút đổi câu, chỉ enable ở cấp 1–2.
- Tin nhắn `content_type = "icebreaker_answer"` được nhận diện UI (viền vàng + nhãn nhỏ "Icebreaker").
- Helper `sendMessage(content, contentType)` thống nhất rate-limit + validation cho cả composer và icebreaker.

## Cổng kiểm thử
- `pnpm typecheck` ✅
- `pnpm lint` ✅ (0 warning)
- `pnpm exec vitest run` ✅ — **51/51** tests, **17 files** (+5 từ PHASE-12).
- `pnpm build` ✅ — 41 routes, `/rooms/[roomId]` 8.21 kB (was 7.36), middleware 26.9 kB.

## Files mới / sửa
- [src/web/src/lib/level/config.ts](src/web/src/lib/level/config.ts) — `LEVEL_CONFIG`, `computeLevelProgress`, `getLevelInfo`.
- [src/web/src/lib/level/config.test.ts](src/web/src/lib/level/config.test.ts) — 3 test cho `LevelInfo` + progress math.
- [src/web/src/lib/icebreaker/questions.ts](src/web/src/lib/icebreaker/questions.ts) — bank 12 câu hỏi tiếng Việt + `pickIcebreakers()`.
- [src/web/src/lib/icebreaker/questions.test.ts](src/web/src/lib/icebreaker/questions.test.ts) — 2 test filter/level.
- [src/web/src/components/shared/level-progress-banner.tsx](src/web/src/components/shared/level-progress-banner.tsx) — SCR-23.
- [src/web/src/components/shared/icebreaker-drawer.tsx](src/web/src/components/shared/icebreaker-drawer.tsx) — SCR-19.
- [src/web/src/app/(app)/rooms/[roomId]/page.tsx](src/web/src/app/(app)/rooms/[roomId]/page.tsx) — wire banner + drawer + helper + style icebreaker bubble.
- [src/web/src/app/api/rooms/friend-rooms/[id]/messages/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/messages/route.ts) — mở rộng `ALLOWED_CONTENT_TYPES` thêm `icebreaker_answer`, `voice_note`, `system`, `sticker`.
- [src/web/src/hooks/use-rooms.ts](src/web/src/hooks/use-rooms.ts) — `SendVars` thêm `content_type?`; optimistic + body cùng đẩy giá trị này.

## Bảo mật
- A03: render text-only qua React, không innerHTML; icebreaker đi qua chính `sendMessage()` → áp dụng cap 2000 ký tự + rate-limit 5/1s; backend tiếp tục PII filter và whitelist `content_type`.
- A04: bank icebreaker là static curated, không tạo kênh upload mới.
- A05: Tiến độ cấp tính phía client từ field do backend trả; quyết định nâng cấp **vẫn do backend** ở PHASE-14 (vote endpoint). UI chỉ hiển thị + gọi vote.

## Bug & Convention
- BugList: 2 mục typecheck/lint khi tích hợp (`LEVEL_CONFIG[1]!`, `eslint-disable` cho re-roll deps).
- Convention: pattern `sendMessage()` chia sẻ giữa hai call-site; static FE config phải mirror backend `level_config`.
- Document: SCR-19 plan reassign sang "Icebreaker Panel" so với spec gốc; backend chưa có endpoint icebreaker / level-overview → defer.

## Việc chưa làm (defer)
- Vote nâng cấp thực sự — sang PHASE-14 (chỉ hiển thị toast info trước mắt).
- Endpoint backend `/api/v1/icebreaker_questions` — đang dùng bank tĩnh.
- Endpoint backend `/api/v1/level-overview` — đang tính client-side.
- System message rendering polish (italic muted dải center) — sẽ làm trong PHASE-14 cùng với event vote/upgrade.
- Re-roll seed hiện reset mỗi khi Dialog mở; chưa cache lựa chọn theo cặp người dùng.
