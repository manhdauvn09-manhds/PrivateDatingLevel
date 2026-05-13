# PHASE-15 Output — Voice (Note + Masked Call) — Scaffold

> Phạm vi: SCR-20 (Voice note recorder) · SCR-21 (Voice call) · SCR-22 (In-Call UI). Backend voice/SFU chưa sẵn sàng → đây là **FE scaffold** với stub upload + mock signalling.

## Phạm vi
- Lib `src/lib/voice` chứa `probeMicPermission()`, `formatDuration()`, hằng số `VOICE_NOTE_MAX_MS = 60s`, `VOICE_CALL_MAX_MS = 30 min`.
- Recorder dialog dùng `MediaRecorder` API, hiển thị thời lượng, preview `<audio>`, tự dừng ở 60s; chỉ enable từ cấp 2.
- Voice note bubble trong chat (placeholder cho audio_url).
- Call page `/rooms/[roomId]/call` (SCR-21+22) — full state machine permission → in_call → ended; mute/loa/end; mask indicator luôn ON; chỉ vào được từ cấp 3.
- BFF stub `POST /api/rooms/friend-rooms/[id]/voice-notes` trả 501 đến khi backend hoàn tất.
- Chat page bổ sung nút Mic (recorder) và nút Phone (chuyển sang call page).
- Xử lý lỗi getUserMedia: denied / no_device / in_use / unsupported.

## Cổng kiểm thử
- `pnpm typecheck` ✅
- `pnpm lint` ✅ (0 warning, sau khi sửa import order)
- `pnpm exec vitest run` ✅ — **58/58** tests, **19 files** (+1 file `voice/index.test.ts`).
- `pnpm build` ✅ — **45 routes**, `/rooms/[roomId]` 14.3 kB, `/rooms/[roomId]/call` 5.42 kB, middleware 26.9 kB.

## Files mới / sửa
- [src/web/src/lib/voice/index.ts](src/web/src/lib/voice/index.ts) — utils.
- [src/web/src/lib/voice/index.test.ts](src/web/src/lib/voice/index.test.ts) — 5 test.
- [src/web/src/components/shared/voice-note-recorder.tsx](src/web/src/components/shared/voice-note-recorder.tsx) — SCR-20.
- [src/web/src/components/shared/voice-note-bubble.tsx](src/web/src/components/shared/voice-note-bubble.tsx) — bubble placeholder.
- [src/web/src/app/(app)/rooms/[roomId]/call/page.tsx](src/web/src/app/(app)/rooms/[roomId]/call/page.tsx) — SCR-21+22.
- [src/web/src/app/api/rooms/friend-rooms/[id]/voice-notes/route.ts](src/web/src/app/api/rooms/friend-rooms/[id]/voice-notes/route.ts) — BFF stub 501.
- [src/web/src/app/(app)/rooms/[roomId]/page.tsx](src/web/src/app/(app)/rooms/[roomId]/page.tsx) — wire mic button, phone link, voice_note bubble.

## Bảo mật
- A04: mask indicator hiển thị nhưng client KHÔNG enforce — pitch shift là server-side (Mediasoup SFU); FE chỉ hiển thị.
- A05: stub 501 cho upload — UI có nhánh `toast.warning` rõ ràng, không treo loading.
- A03: voice note multipart, không innerHTML; bubble dùng `<audio src>` attribute (text-set, không HTML inject).
- A01: `getUserMedia` chỉ xin permission khi user mở dialog/page tương ứng — tránh tracking.
- Cleanup discipline: mọi MediaStream đều được stop trong `useEffect` cleanup → không leak microphone.

## Bug & Convention
- BugList: 1 mục `import/order` (sắp xếp lại voice-* trước vote-*).
- Convention: tách lib `voice` khỏi UI; cleanup discipline cho MediaStream; state-machine union type cho call.
- Document: BE chưa có `/voice-notes` upload + WebRTC signalling → defer; SCR-20/22 trong spec gốc khác phân công plan.

## Việc chưa làm (defer)
- WebRTC signalling thực qua WS + Mediasoup SFU client → cần backend voice-svc trước.
- Pitch verify bằng analyser → IT phase sau backend ready.
- Waveform vẽ cho voice note bubble → chờ backend trả `waveform_peaks[]` hoặc compute client-side khi có audio_url.
- Encrypted-at-rest cho voice note → backend MinIO encryption layer (PHASE-15b).
- Browser compat audit Safari WebRTC quirks → PHASE-18 a11y/perf audit.
