# PHASE-05 Report — Design System (shadcn-style primitives + shared components)
**Date**: 2026-05-02
**Status**: ✅ Done

## 1. Scope đã làm

**File mới (FE — primitives `components/ui/`)**:
- [src/web/src/components/ui/button.tsx](../src/web/src/components/ui/button.tsx) — cva variants (default/destructive/outline/secondary/ghost/link) × sizes (default/sm/lg/icon), `asChild` qua Radix Slot.
- [src/web/src/components/ui/input.tsx](../src/web/src/components/ui/input.tsx), [src/web/src/components/ui/textarea.tsx](../src/web/src/components/ui/textarea.tsx), [src/web/src/components/ui/label.tsx](../src/web/src/components/ui/label.tsx).
- [src/web/src/components/ui/card.tsx](../src/web/src/components/ui/card.tsx) — Card/Header/Title/Description/Content/Footer.
- [src/web/src/components/ui/badge.tsx](../src/web/src/components/ui/badge.tsx), [src/web/src/components/ui/skeleton.tsx](../src/web/src/components/ui/skeleton.tsx), [src/web/src/components/ui/separator.tsx](../src/web/src/components/ui/separator.tsx), [src/web/src/components/ui/spinner.tsx](../src/web/src/components/ui/spinner.tsx).
- [src/web/src/components/ui/dialog.tsx](../src/web/src/components/ui/dialog.tsx), [src/web/src/components/ui/avatar.tsx](../src/web/src/components/ui/avatar.tsx), [src/web/src/components/ui/tabs.tsx](../src/web/src/components/ui/tabs.tsx).
- [src/web/src/components/ui/checkbox.tsx](../src/web/src/components/ui/checkbox.tsx), [src/web/src/components/ui/radio-group.tsx](../src/web/src/components/ui/radio-group.tsx), [src/web/src/components/ui/switch.tsx](../src/web/src/components/ui/switch.tsx), [src/web/src/components/ui/select.tsx](../src/web/src/components/ui/select.tsx).
- [src/web/src/components/ui/tooltip.tsx](../src/web/src/components/ui/tooltip.tsx), [src/web/src/components/ui/dropdown-menu.tsx](../src/web/src/components/ui/dropdown-menu.tsx).
- [src/web/src/components/ui/form.tsx](../src/web/src/components/ui/form.tsx) — `useZodForm` + Form/FormField/FormItem/FormLabel/FormControl/FormDescription/FormMessage.

**File mới (FE — composites `components/shared/`)**:
- [src/web/src/components/shared/empty-state.tsx](../src/web/src/components/shared/empty-state.tsx)
- [src/web/src/components/shared/error-boundary.tsx](../src/web/src/components/shared/error-boundary.tsx)
- [src/web/src/components/shared/page-header.tsx](../src/web/src/components/shared/page-header.tsx)
- [src/web/src/components/shared/loading-page.tsx](../src/web/src/components/shared/loading-page.tsx)
- [src/web/src/components/shared/confirm-dialog.tsx](../src/web/src/components/shared/confirm-dialog.tsx)
- [src/web/src/components/shared/stepper.tsx](../src/web/src/components/shared/stepper.tsx)
- [src/web/src/components/shared/infinite-scroll.tsx](../src/web/src/components/shared/infinite-scroll.tsx)
- [src/web/src/components/shared/private-avatar.tsx](../src/web/src/components/shared/private-avatar.tsx) — PII-safe (chỉ initial, không hiển thị nickname).

**Tests (vitest)**:
- [src/web/src/components/ui/button.test.tsx](../src/web/src/components/ui/button.test.tsx) — 4 tests.
- [src/web/src/components/shared/stepper.test.tsx](../src/web/src/components/shared/stepper.test.tsx) — 2 tests.
- [src/web/src/components/shared/private-avatar.test.tsx](../src/web/src/components/shared/private-avatar.test.tsx) — 3 tests.

**File sửa**:
- [src/web/src/components/providers/providers.tsx](../src/web/src/components/providers/providers.tsx) — thêm `TooltipProvider` bao quanh tree.
- [src/web/src/app/(app)/playground/page.tsx](../src/web/src/app/(app)/playground/page.tsx) — viết lại showcase dùng đầy đủ primitives + ConfirmDialog + Stepper + EmptyState + DropdownMenu + Tooltip.
- [src/web/src/i18n/messages/vi.json](../src/web/src/i18n/messages/vi.json), [src/web/src/i18n/messages/en.json](../src/web/src/i18n/messages/en.json) — bổ sung namespace `playground.*`.

## 2. Quyết định kỹ thuật

- **Manual primitives, không CLI**: shadcn CLI v2 silent-fail trên Tailwind v3 → viết tay wrapper Radix + `cva`. Lợi: kiểm soát hoàn toàn token, đồng bộ với theme (PHASE-04). Hại: tự bảo trì khi Radix nâng major.
- **2-tier component**: `components/ui/` cho primitive (không business), `components/shared/` cho composite (có UX/PII rule). Quy ước này log vào [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md).
- **`useZodForm` thay `useForm`**: gói sẵn `zodResolver` + `mode: "onTouched"`; generic `z.infer<TSchema> & FieldValues` để TS thoả constraint của RHF.
- **`PrivateAvatar` PII-safe**: nickname chỉ dùng để tạo initial chữ cái đầu (uppercase); không bao giờ render full nickname làm visible text → giảm rủi ro screenshot leak.
- **`ErrorBoundary` không leak `error.message`**: fallback chỉ hiển thị title generic + Retry; chi tiết lỗi đẩy ra `onError` callback (PHASE-18b sẽ nối Sentry).
- **Dialog focus trap dựa Radix**: tránh tự viết, mọi accessibility (ESC, focus return, `aria-modal`) đã có.
- **TooltipProvider ở root**: 1 instance toàn app, `delayDuration` mặc định 200ms; tránh lặp ở từng usage.

## 3. Gates

| Gate                | Kết quả  | Note |
|---------------------|----------|------|
| Typecheck (tsc)     | ✅ pass  | 0 errors (sau khi fix override + zod generic) |
| Lint (next lint)    | ✅ pass  | 0 warnings |
| Unit tests (vitest) | ✅ 16/16 | +9 tests mới (button×4, stepper×2, avatar×3) |
| Build (next build)  | ✅ pass  | 3 routes static; playground 31.5 kB / 156 kB First Load |
| Security (S5)       | ✅ done  | 2 entry mới (ErrorBoundary leak, Dialog focus trap) |
| Convention (S6)     | ✅ done  | 3 entry mới (2-tier component, override modifier, RHF generic) |

## 4. Bug đã log

3 entry PHASE-05 trong [BugList.md](../BugList.md):
- shadcn CLI v2 silent-fail → manual Radix wrappers (fixed).
- `noImplicitOverride` báo lỗi `ErrorBoundary` (fixed bằng `override`).
- `useZodForm` generic không thoả `FieldValues` (fixed bằng intersect type).

## 5. Doc liên-phase

- Bộ primitives/composite này là source-of-truth — phase sau (06+) **import từ đây**, không tự viết Button/Dialog mới.
- `useZodForm` sẽ dùng cho mọi form (sign-in, profile, room create…) ở các phase sau.
- `PrivateAvatar` quy ước PII áp dụng cho toàn app — phase Profile (PHASE-09) phải dùng wrapper này, không gọi trực tiếp `Avatar` Radix.
- Playground page giữ lại làm regression visual check; PHASE-18b có thể chuyển thành Storybook nếu cần.

## 6. Pending / theo dõi

- WEB_FRONTEND_DESIGN.md cần cập nhật danh sách primitive + PII rule cho `PrivateAvatar` (defer PHASE-09).
- Visual regression test (Chromatic / Percy) chưa setup — defer PHASE-18b.
- Storybook: chưa setup — playground page thay tạm.
- ErrorBoundary chưa nối Sentry → defer PHASE-18b.

## 7. Câu hỏi cho user

OK PHASE-06 (Auth Flow — BFF cookie + middleware)?
