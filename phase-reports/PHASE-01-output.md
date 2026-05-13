# PHASE-01 Report — Project Scaffold
**Date**: 2026-05-01
**Status**: ✅ Done

## 1. Scope đã làm
**File mới tạo (web project)**:
- `src/web/` — toàn bộ scaffold Next.js 14 (App Router, TypeScript, src-dir, alias `@/*`)
- `src/web/components.json` — shadcn config (preset `base-nova`, base color `neutral`, icon library `lucide`)
- `src/web/src/lib/utils.ts` — helper `cn()` (clsx + tailwind-merge)
- `src/web/src/app/page.tsx` — placeholder home (PHASE-01 badge + brand headline)
- `src/web/src/app/page.test.tsx` — smoke unit test (Vitest + RTL)
- `src/web/vitest.config.ts`, `vitest.setup.ts`
- `src/web/.env.example` — template env (placeholder cho OIDC/cookie/backend URL — sẽ điền dần ở phase sau)

**File sửa (đã có sẵn từ create-next-app, được rewrite)**:
- `src/web/tailwind.config.ts` — thêm `darkMode: ["class"]`, container, full shadcn HSL color tokens, brand `#7c6aef` (50→900), keyframes accordion, plugin `tailwindcss-animate`
- `src/web/src/app/globals.css` — shadcn HSL CSS variables (light + `.dark` scope), `--ring` map sang brand
- `src/web/next.config.mjs` — `reactStrictMode`, `productionBrowserSourceMaps:false`, `poweredByHeader:false`, **stub security headers** (CSP, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy, HSTS)
- `src/web/src/app/layout.tsx` — `lang="vi"`, `className="dark"` mặc định, font Inter (Google), metadata `robots: noindex/nofollow`
- `src/web/package.json` — scripts: `dev`/`build`/`start` (port 3000), `lint`, `typecheck`, `test`, `test:watch`, `test:ui`

**Module/feature hoàn thành**:
- Project boots (`pnpm dev` → `http://localhost:3000` HTTP 200, render đúng "PrivateLevelUp v2")
- Smoke test pass (2/2)
- Type-check pass
- ESLint pass

## 2. Quyết định kỹ thuật

| # | Quyết định | Lý do |
|---|-----------|-------|
| 1 | Pin `next@14.2.x` (không lên 15) | Tuân thủ `WEB_FRONTEND_DESIGN.md` §1 (Next.js 14 App Router) |
| 2 | shadcn preset `base-nova` (không phải `new-york` như plan) | shadcn CLI mới (May 2026) không còn flag `--style new-york`/`--base-color`; mặc định `base-nova` cho `--template next`. Components.json vẫn ghi `baseColor: "neutral"`. **Khác plan** — log vào `ImproveDocument.md` ở PHASE-02. |
| 3 | Manual viết `globals.css` + `tailwind.config.ts` | shadcn init (mới) chỉ tạo `components.json` + `lib/utils.ts`, KHÔNG inject Tailwind v3 tokens (preset `base-nova` hướng tới Tailwind v4). Tự viết HSL var theo chuẩn shadcn cũ để giữ Tailwind v3 hoạt động. |
| 4 | Dark mode mặc định (`<html className="dark">`) | Theo design doc §3.4 |
| 5 | Inter từ `next/font/google` thay cho Geist local | Đơn giản, Next preload tốt; tuần tự convert sang Geist nếu cần ở PHASE-04 |
| 6 | `robots: noindex/nofollow` | Internal app, không expose ra search engine |
| 7 | Vitest + RTL + jsdom | Tương thích Next 14 + RSC, fast (esbuild) |
| 8 | Security headers stub đã có ở PHASE-01 (sớm hơn plan) | "Defense in depth" — tránh dev quên; sẽ siết chặt ở PHASE-04/18b |

## 3. Test
- **UT**: pass **2/2** (`src/app/page.test.tsx` — render headline + PHASE-01 badge)
- **IT**: N/A (chưa có module liên kết)
- **Lint**: `next lint` — `✔ No ESLint warnings or errors`
- **Typecheck**: `tsc --noEmit` — pass
- **Smoke runtime**: `pnpm dev` → `GET / 200` + body chứa "PrivateLevelUp v2"

## 4. Bug & Improve summary

> Note: 4 file log (`BugList.md`, `ImproveDocument.md`, `ImproveSecurityDocument.md`, `ImproveCodingConventionDocument.md`) sẽ được tạo ở **PHASE-02 — Tooling, CI, Docker, Log Infrastructure**. Các entry dưới đây sẽ được port qua khi file được tạo.

**Pending entry (sẽ ghi vào file log ở PHASE-02)**:

| Loại | Phase | Mô tả | Status |
|------|-------|-------|--------|
| ImproveDocument | PHASE-01 | shadcn CLI mới không còn `--style new-york` — preset thực tế là `base-nova`. Cần update `WEB_FRONTEND_DESIGN.md` §3 ghi rõ "shadcn preset: base-nova (Tailwind v3 tokens override)". | pending |
| ImproveDocument | PHASE-01 | Plan ghi "Tổng số phase: 14" (header `IMPLEMENTATION_PLAN.md` dòng 4) nhưng đã restructure 18. Cập nhật header. | pending |
| ImproveSecurityDocument | PHASE-01 | CSP đã có nhưng ở dạng stub cho phép `'unsafe-inline'`/`'unsafe-eval'` cho HMR. Phải siết chặt ở production (PHASE-18b). | pending |
| ImproveSecurityDocument | PHASE-01 | `COOKIE_SECRET` placeholder trong `.env.example` = `change-me-in-prod`. PHASE-06 phải sinh secret mạnh và đẩy vào Vault/secrets manager. | pending |
| ImproveCodingConvention | PHASE-01 | Chưa có Prettier + `prettier-plugin-tailwindcss` + Husky + lint-staged. Plan PHASE-02 sẽ làm. | pending |
| ImproveCodingConvention | PHASE-01 | Chưa có `tsconfig` strict mode chỉnh sâu (no-unchecked-indexed-access, exactOptionalPropertyTypes). PHASE-02 review. | pending |

## 5. API/Schema/Data đã chốt
- Path alias: `@/*` → `src/web/src/*`
- Brand color: `#7c6aef` (HSL `250 78% 67%`) — đồng bộ giữa Tailwind tokens + CSS var `--primary`/`--ring`
- Cookie names (sẽ dùng từ PHASE-06): `pld_session`, `pld_refresh`, `pld_pkce`
- Dev port: `3000`
- Test framework: Vitest 4.x (file pattern: `src/**/*.{test,spec}.{ts,tsx}`)

## 6. Cảnh báo cho phase sau

**PHASE-02 (Tooling, CI, Docker, Log Infrastructure)** — bắt buộc làm các việc sau trước khi sang PHASE-03:
1. Tạo 4 file log root + thư mục `phase-reports/_template.md` theo §0.2
2. Port các "Pending entry" từ mục 4 trên vào file log thật
3. Husky + lint-staged + Prettier + `prettier-plugin-tailwindcss`
4. Playwright setup + 1 sample E2E (ping `localhost:3000`, assert "PrivateLevelUp v2")
5. GitHub Actions `.github/workflows/web-ci.yml` (install → lint → typecheck → test → build)
6. Dockerfile multi-stage (`node:20-alpine`)
7. Update `src/docker-compose.yml` thêm service `web`; `src/nginx/nginx.conf` thêm upstream `web`
8. Makefile targets: `web-dev`, `web-build`, `web-lint`, `web-test`, `web-typecheck`, `web-docker`
9. Sửa `tsconfig.json` strict-mode level cao hơn (đề xuất ở mục 4)

**PHASE-04 (App Shell)** — lưu ý:
- shadcn add components phải verify Tailwind v3 compatibility (preset `base-nova` của CLI mới có thể sinh component dùng Tailwind v4 syntax). Nếu có conflict, fallback dùng shadcn v0 templates manual hoặc nâng Tailwind lên v4.

**PHASE-06 (Auth)** — lưu ý:
- `connect-src` trong CSP hiện cho phép `http://localhost:*` — chỉ giữ ở dev. Production phải đổi sang đúng domain backend.

## 7. Snapshot index

**Dependency versions** (key, từ `src/web/package.json`):
```
next                                14.2.35
react / react-dom                   ^18
typescript                          ^5
tailwindcss                         ^3.4.1
zustand                             ^5.0.12
@tanstack/react-query               ^5.100.6
@tanstack/react-query-devtools      ^5.100.6
ky                                  ^2.0.2          ⚠ pnpm chọn v2 — verify ESM compat ở PHASE-04
react-hook-form                     ^7.74.0
zod                                 ^4.4.1
@hookform/resolvers                 ^5.2.2
lucide-react                        ^1.14.0         ⚠ verify icon set ở PHASE-05
framer-motion                       ^12.38.0
next-intl                           ^4.11.0
sonner                              ^2.0.7
date-fns                            ^4.1.0
clsx                                ^2.1.1
class-variance-authority            ^0.7.1
tailwind-merge                      ^3.5.0
tailwindcss-animate                 ^1.0.7
vitest                              4.1.5
@testing-library/react              16.3.2
@testing-library/jest-dom           (latest)
jsdom                               29.1.1
@vitejs/plugin-react                6.0.1
```

**pnpm**: 9.15.0 (cài qua `npm install -g pnpm@9.15.0` — corepack bị EPERM do node ở Program Files)
**Node**: 20.19.2

**Tag git** (đề xuất user push sau khi review):
```
git tag phase-01-done
```

**Cấu trúc thư mục `src/web/` cuối PHASE-01**:
```
src/web/
├── components.json
├── next.config.mjs            (security headers stub)
├── package.json               (8 scripts)
├── pnpm-lock.yaml
├── postcss.config.mjs
├── tailwind.config.ts         (shadcn tokens + brand)
├── tsconfig.json
├── vitest.config.ts
├── vitest.setup.ts
├── .env.example
├── .eslintrc.json             (mặc định Next)
├── .gitignore
└── src/
    ├── app/
    │   ├── favicon.ico
    │   ├── fonts/             (Geist — chưa dùng, có thể xóa ở PHASE-04)
    │   ├── globals.css        (shadcn HSL vars)
    │   ├── layout.tsx         (dark mode, Inter, lang=vi, noindex)
    │   ├── page.tsx           (placeholder)
    │   └── page.test.tsx      (smoke 2/2 pass)
    └── lib/
        └── utils.ts           (cn helper)
```
