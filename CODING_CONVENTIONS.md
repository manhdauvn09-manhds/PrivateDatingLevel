# Coding Conventions — Private LevelUp Dating (Web v2)

**Áp dụng**: từ PHASE-02 trở đi cho toàn bộ code TypeScript/React/Next.js trong [src/web/](src/web/).
Backend Go tham chiếu `gofmt` + `golangci-lint` (đã có trước đó).

## 1. Naming

| Loại | Quy ước | Ví dụ |
|------|---------|-------|
| React component file | PascalCase | `Button.tsx`, `ProfileCard.tsx` |
| Next.js route folder | kebab-case | `sign-in/page.tsx`, `friend-rooms/page.tsx` |
| Hook file | camelCase, prefix `use` | `useSse.ts`, `useAuth.ts` |
| Util / lib file | kebab-case | `api-client.ts`, `format-date.ts` |
| Zustand store | camelCase, suffix `.store.ts` | `auth.store.ts`, `chat.store.ts` |
| Type / interface | PascalCase | `User`, `RoomState`, `SuggestionDto` |
| Constant | SCREAMING_SNAKE_CASE | `MAX_FRIENDS = 5` |
| CSS variable | kebab-case, prefix theo lớp | `--brand-primary`, `--radius-md` |

## 2. File structure (src/web/src/)
```
app/                  # Next.js App Router (route groups)
components/
  ui/                 # shadcn primitives
  shared/             # custom shared (EmptyState, Stepper, ...)
  <feature>/          # feature components (e.g. chat/, profile/)
hooks/                # use* React hooks
lib/
  api/                # ky client + endpoint wrappers
  auth/               # cookie / session helpers (server-side)
  utils.ts            # cn() and small pure helpers
store/                # Zustand stores
types/
  api.d.ts            # generated from openapi.yaml
  index.ts            # shared types
messages/             # next-intl JSON
```

## 3. TypeScript

- `strict: true` + `noUncheckedIndexedAccess` + `noImplicitOverride` + `noFallthroughCasesInSwitch` + `forceConsistentCasingInFileNames`.
- Không dùng `any` — dùng `unknown` rồi narrow.
- Type imports: `import type { Foo } from "..."`.
- Ưu tiên `interface` cho object shape công khai, `type` cho union/intersection.
- React component: prop type tên `XxxProps` (`ButtonProps`).

## 4. React / Next.js

- Mặc định **Server Component**. Chỉ thêm `"use client"` khi cần hook/state/event.
- Không gọi API browser từ Server Component (dùng `fetch` server-side hoặc Route Handler proxy).
- Data fetching:
  - Server: `fetch` trong RSC hoặc Route Handler.
  - Client: TanStack Query (`useQuery`/`useMutation`) — không gọi `fetch` trực tiếp trong component.
- Form: React Hook Form + Zod resolver, không tự setState.
- Routing: Next.js App Router (`app/`); KHÔNG dùng `pages/`.

## 5. State management
- **Server state** → TanStack Query.
- **Client UI state** → Zustand (1 store / domain, không global god-object).
- Query key: tuple `[resource, scope?, params?]` — ví dụ `['rooms']`, `['room', roomId, 'messages']`.

## 6. Styling
- TailwindCSS only; không inline `style={}` trừ khi cần dynamic color.
- Class order tự động sắp xếp bằng `prettier-plugin-tailwindcss`.
- Token: dùng CSS var (`bg-background`, `text-foreground`, `text-brand`) — tránh hardcode `#...`.

## 7. Imports

Thứ tự (auto-fix bởi ESLint):
1. Builtin (`node:fs`, `react`)
2. External (`next`, `lucide-react`, `zod`)
3. Internal absolute (`@/components/...`, `@/lib/...`)
4. Relative (`./`, `../`)
5. Type-only imports cuối nhóm.

## 8. Commit message — Conventional Commits

```
<type>(<scope>): <subject>

[optional body]
```

`type` ∈ `feat | fix | docs | style | refactor | perf | test | chore | build | ci | revert`
Ví dụ: `feat(auth): add OIDC callback route`, `fix(chat): debounce typing event`.

## 9. Quality gates (bắt buộc xanh trước merge)

| Gate | Lệnh | CI step |
|------|------|---------|
| Lint | `pnpm lint` | ✓ |
| Typecheck | `pnpm typecheck` | ✓ |
| Unit test | `pnpm test` | ✓ |
| Format | `pnpm format:check` | ✓ |
| Audit (no high/critical) | `pnpm audit --prod` | ✓ |
| Secret scan | `gitleaks detect` | ✓ |
| Build | `pnpm build` | ✓ |

Pre-commit (lint-staged): `eslint --fix` + `prettier --write` + `tsc --noEmit` (incremental).

## 10. Test

- Unit / component → Vitest + React Testing Library, file `*.test.tsx` cạnh source.
- E2E → Playwright, folder `e2e/`.
- Mock backend → MSW (PHASE-04 trở đi).
- Coverage tối thiểu **70%** cho branches từ PHASE-06.

## 11. Accessibility

- Mọi tương tác phải có `aria-label` hoặc text label hữu nghĩa.
- Focus visible — không tắt outline.
- Component shadcn đã đạt WCAG AA — giữ nguyên semantic.

## 12. Logging & error handling

- Server-side log via `console` (Next.js capture); production replace bằng pino + structured JSON ở PHASE-18.
- Component level → Error Boundary (`components/shared/ErrorBoundary.tsx`).
- Toast user-facing error: `sonner.toast.error()` với message Việt hoá.
