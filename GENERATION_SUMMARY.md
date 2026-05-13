# Tài liệu thiết kế — Tổng kết

**Project**: Private LevelUp Dating
**Phiên bản tài liệu**: v2.0 (Web-first)
**Ngày cập nhật**: 01/05/2026
**Thay đổi chính so với v1**: Frontend chuyển từ Flutter mobile sang **Next.js 14 (Web)**. Native iOS/Android sẽ làm sau.

---

## 1. Tài liệu chính

| File | Mục đích | Trạng thái v2 |
|------|----------|---------------|
| [WEB_FRONTEND_DESIGN.md](WEB_FRONTEND_DESIGN.md) | **Tài liệu master cho FE web** — stack, cấu trúc thư mục, auth flow, routing, state, security, mapping screen → route | ✓ Mới |
| [ArchitectureDesign.html](ArchitectureDesign.html) | Sơ đồ kiến trúc 7 layer (client → infra), data flow diagrams | ✓ Đã cập nhật phần Client + flows |
| [ScreenFlow.html](ScreenFlow.html) | Sơ đồ flow giữa 45 màn hình (groups, transitions) | — Không đổi (không phụ thuộc tech stack) |
| [schema.sql](schema.sql) | Schema MySQL (identity_zone + dating_zone) | — Không đổi |
| [src/SETUP_GUIDE.md](src/SETUP_GUIDE.md) | Hướng dẫn setup Docker + dev | ✓ Đã thay phần mobile bằng web |
| [screens/SCR-01..45.md](screens) | Spec chi tiết từng màn hình | ✓ Đã transform Flutter → Web |

---

## 2. Bộ 45 Screen Spec

| ID | Tên | Module | Service | Route web |
|----|-----|--------|---------|-----------|
| SCR-01 | App Splash / Loading | Onboarding | auth-svc | `/` |
| SCR-02 | Onboarding Walkthrough | Onboarding | profile-svc | `/onboarding` |
| SCR-03 | SSO Sign-In | Onboarding | auth-svc, identity-svc | `/sign-in` |
| SCR-04 | Verification Status | Onboarding | identity-svc | `/verification` |
| SCR-05 | ReVerify Prompt | Onboarding | identity-svc | `/verification/reverify` |
| SCR-06 | Account Deactivated | Onboarding | auth-svc, admin-svc | `/account/deactivated` |
| SCR-07 | Profile Step1: Basic | Profile Setup | profile-svc | `/profile/setup/1` |
| SCR-08 | Profile Step2: Interests | Profile Setup | profile-svc | `/profile/setup/2` |
| SCR-09 | Profile Step3: Preferences | Profile Setup | profile-svc | `/profile/setup/3` |
| SCR-10 | My Profile | Profile Setup | profile-svc | `/profile/me` |
| SCR-11 | Home / AI Suggestions | Discovery | matching-svc, room-svc | `/home` |
| SCR-12 | Match Profile Preview | Discovery | profile-svc | `/profile/[id]` |
| SCR-13 | Search / Filter | Discovery | matching-svc | `/search` |
| SCR-14 | Send Request Modal | Discovery | room-svc | Dialog |
| SCR-15 | Incoming Requests | Friend Mgmt | room-svc | `/requests/incoming` |
| SCR-16 | Sent Requests | Friend Mgmt | room-svc | `/requests/sent` |
| SCR-17 | Friend Rooms List | Friend Mgmt | room-svc | `/rooms` |
| SCR-18 | Chat Room | Communication | room-svc | `/rooms/[roomId]` |
| SCR-19 | Icebreaker Panel | Communication | room-svc | `/rooms/[roomId]/icebreakers` |
| SCR-20 | Voice Note Recorder | Communication | room-svc | Dialog |
| SCR-21 | Voice Call (Mask) | Communication | room-svc | `/rooms/[roomId]/voice` |
| SCR-22 | In-Call UI | Communication | room-svc | Overlay |
| SCR-23 | Level Progress | Level System | room-svc | Banner |
| SCR-24 | Level Vote Form | Level System | room-svc | `/rooms/[roomId]/vote` |
| SCR-25 | Level Result Reveal | Level System | room-svc | Dialog |
| SCR-26 | Vote Stop Confirm | Level System | room-svc | Dialog |
| SCR-27 | Room Closed | Level System | room-svc | `/rooms/[roomId]/closed` |
| SCR-28 | Block User | Safety | room-svc, admin-svc | Dialog |
| SCR-29 | Report User | Safety | admin-svc | `/rooms/[roomId]/report` |
| SCR-30 | Level 5 Reveal Request | Level 5 | room-svc | Dialog |
| SCR-31 | Mutual Reveal Result | Level 5 | room-svc | `/rooms/[roomId]/reveal` |
| SCR-32 | Schedule Date | Level 5 | room-svc | Dialog |
| SCR-33 | Commit Request | Level 5 | room-svc | Dialog |
| SCR-34 | Partnership Confirmed | Level 5 | room-svc | `/partnership` |
| SCR-35 | Partner Unavailable | Level 5 | room-svc | Dialog |
| SCR-36 | Notifications List | Notifications | room-svc | `/notifications` |
| SCR-37 | Notification Settings | Settings | profile-svc | `/settings/notifications` |
| SCR-38 | Settings Main | Settings | profile-svc | `/settings` |
| SCR-39 | Vacation Mode | Settings | profile-svc | `/settings/vacation` |
| SCR-40 | Account / Privacy | Settings | profile-svc, identity-svc | `/settings/account` |
| SCR-41 | Admin Sign-in | Admin | admin-svc | `/admin/sign-in` |
| SCR-42 | Admin Dashboard | Admin | admin-svc | `/admin` |
| SCR-43 | Reports Queue | Admin | admin-svc | `/admin/reports` |
| SCR-44 | User Detail (Admin) | Admin | admin-svc | `/admin/users/[id]` |
| SCR-45 | Audit Log | Admin | admin-svc | `/admin/audit` |

**Tổng**: 45 màn hình, gộp vào codebase Next.js duy nhất qua route groups `(public)` / `(app)` / `(admin)`.

---

## 3. Cấu trúc mỗi file SCR-*.md

Sau khi cập nhật v2, mỗi file giữ 16 section như cũ nhưng nội dung đã đổi:

| Section | v1 (Flutter) | v2 (Web) |
|---------|--------------|----------|
| Meta | Platform: Mobile / Web | Platform: **Web (Responsive, PWA)** |
| Architecture Context | (giữ nguyên) | (giữ nguyên) |
| Wireframe | ASCII art | ASCII art (giữ nguyên) |
| Component Tree | Flutter widgets | **React components** (mapping ở `WEB_FRONTEND_DESIGN.md` mục 9) |
| Data Models | `dart` class | **TypeScript interface** + zod |
| State Management | Riverpod providers | **Zustand store + TanStack Query** |
| States | (giữ nguyên) | (giữ nguyên) |
| Actions & Events | (giữ nguyên) | (giữ nguyên) |
| API Endpoints | (giữ nguyên) | (giữ nguyên — backend không đổi) |
| API Examples | (giữ nguyên) | (giữ nguyên) |
| Database Tables | (giữ nguyên) | (giữ nguyên) |
| DB Query Patterns | (giữ nguyên) | (giữ nguyên) |
| Business Rules (VI) | (giữ nguyên) | (giữ nguyên) |
| Error Handling | (giữ nguyên) | (giữ nguyên) |
| Navigation Guards | GoRouter | **Next.js middleware + redirect()** |
| Implementation Notes | Flutter / Riverpod / SecureStorage | **Next.js / Zustand / TanStack / httpOnly cookie** |

---

## 4. Backend & Database — KHÔNG đổi

- 6 microservices Go (auth/identity/profile/matching/room/admin) giữ nguyên.
- Schema MySQL `identity_zone` + `dating_zone` giữ nguyên.
- Redis 7, MinIO, Nginx giữ nguyên.

**Thay đổi nhỏ cần làm**:
1. `room-svc` thêm endpoint SSE: `GET /api/v1/sse/notifications`.
2. `auth-svc` thêm OIDC redirect URI cho web origin.
3. WebSocket auth chấp nhận thêm cookie (ngoài query `?token=…`).

---

## 5. Phase triển khai (cho team dev)

| Phase | Mô tả | Output |
|-------|-------|--------|
| 0 | Scaffold Next.js, tooling, CI | `src/web/` chạy `pnpm dev` |
| 1 | Auth + AppShell | SCR-01..06 |
| 2 | Profile setup + view | SCR-07..10, 12 |
| 3 | Discovery + Friend request | SCR-11, 13..16 |
| 4 | Friend rooms + Chat (text) | SCR-17..19, 23 |
| 5 | Level vote + transitions | SCR-24..27 |
| 6 | Voice note + Voice call | SCR-20..22 |
| 7 | Level 5 + Partnership | SCR-30..35 |
| 8 | Safety + Settings | SCR-28..29, 36..40 |
| 9 | Admin panel | SCR-41..45 |
| 10 | PWA manifest + perf tuning | Lighthouse > 90 |
| 11 *(sau)* | Native mobile | React Native hoặc Flutter |

---

## 6. Lưu trữ tài liệu v1 (Flutter)

Các tham chiếu Flutter cũ trong workspace:
- `src/mobile/` — code scaffold Flutter, **giữ làm tham khảo** cho phase native sau.
- Các snippet Dart trong SCR-*.md đã được thay bằng TypeScript tương ứng (xem mapping ở [WEB_FRONTEND_DESIGN.md §9](WEB_FRONTEND_DESIGN.md)).

---

**Hết tài liệu tổng kết.**
