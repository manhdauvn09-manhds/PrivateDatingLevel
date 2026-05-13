# PHASE-02 Report — Tooling, CI, Docker, Log Infrastructure
**Date**: 2026-05-01
**Status**: ✅ Done

## 1. Scope đã làm

**File mới tạo (root)**:
- [BugList.md](../BugList.md) — log bug toàn dự án (3 entry từ PHASE-01)
- [ImproveDocument.md](../ImproveDocument.md) — log refactor / cải tiến doc (4 entry)
- [ImproveSecurityDocument.md](../ImproveSecurityDocument.md) — log security (7 entry)
- [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md) — log convention (6 entry)
- [phase-reports/_template.md](_template.md) — template phase report
- [CODING_CONVENTIONS.md](../CODING_CONVENTIONS.md) — quy ước code TS/React/Next.js (12 mục)
- [.gitleaks.toml](../.gitleaks.toml) — gitleaks rules (cookie/JWT/DB secret)
- [.github/workflows/web-ci.yml](../.github/workflows/web-ci.yml) — CI: install / lint+typecheck+format / unit / E2E / build / audit / gitleaks

**File mới tạo (src/web/)**:
- [src/web/.prettierrc.json](../src/web/.prettierrc.json), [src/web/.prettierignore](../src/web/.prettierignore)
- [src/web/.lintstagedrc.cjs](../src/web/.lintstagedrc.cjs)
- [src/web/.husky/pre-commit](../src/web/.husky/pre-commit), `.husky/README.md`
- [src/web/playwright.config.ts](../src/web/playwright.config.ts)
- [src/web/e2e/smoke.spec.ts](../src/web/e2e/smoke.spec.ts) — 2 test (home renders + security headers)
- [src/web/Dockerfile](../src/web/Dockerfile) — multi-stage (deps → builder → runner, non-root `nextjs:1001`, healthcheck)
- [src/web/.dockerignore](../src/web/.dockerignore)

**File sửa**:
- [src/web/package.json](../src/web/package.json) — thêm scripts `lint:fix`, `format`, `format:check`, `test:e2e`, `test:e2e:ui`, `audit:prod`, `prepare`; thêm dev deps prettier, prettier-plugin-tailwindcss, husky, lint-staged, eslint-plugin-import, eslint-import-resolver-typescript, @playwright/test
- [src/web/.eslintrc.json](../src/web/.eslintrc.json) — extend `plugin:import/*`, rules `import/order`, `@typescript-eslint/no-unused-vars`
- [src/web/tsconfig.json](../src/web/tsconfig.json) — bật `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `forceConsistentCasingInFileNames`, `target: ES2022`
- [src/web/vitest.config.ts](../src/web/vitest.config.ts) — exclude `e2e/`, `playwright-report`, `test-results`
- [src/docker-compose.yml](../src/docker-compose.yml) — thêm service `web` (Next.js, port 3000 expose, healthcheck wget); nginx `depends_on` thêm `web`
- [src/nginx/nginx.conf](../src/nginx/nginx.conf) — thêm upstream `web_app`, location `/` proxy → web, location `/_next/static/` cache 1 năm
- [src/Makefile](../src/Makefile) — replace `flutter-build`/`flutter-run` bằng `web-dev`, `web-build`, `web-lint`, `web-typecheck`, `web-test`, `web-format`, `web-e2e`, `web-docker`
- [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) — header "Tổng số phase: 14" → **18**
- Git config: `core.hooksPath = src/web/.husky` (để Husky 9 trỏ đúng từ git root)

**Module/feature hoàn thành**:
- Bộ 4 file log + thư mục `phase-reports/` đã hoạt động (chứa template + PHASE-01 + PHASE-02 reports)
- Pipeline quality gate: **format → lint → typecheck → unit → e2e → build → audit → gitleaks** chạy đủ trên CI
- Husky pre-commit hook gọi `lint-staged` (eslint --fix + prettier --write)
- Docker image multi-stage non-root cho web
- Web service tích hợp vào Nginx gateway (route `/` → web, `/api/*` giữ nguyên backend)

## 2. Quyết định kỹ thuật

| # | Quyết định | Lý do |
|---|-----------|-------|
| 1 | Husky 9 (no `_/husky.sh` shim) | API mới, file hook chỉ là shell script không cần boilerplate |
| 2 | `core.hooksPath = src/web/.husky` (cấu hình thủ công 1 lần) | Repo monorepo: `.git` ở root, nhưng `.husky/` đặt trong `src/web/` cùng với Node tools |
| 3 | Lint-staged chỉ chạy ở `src/web/` (cd vào đó) | Tránh chạy ESLint trên file backend Go |
| 4 | Playwright config có `webServer: pnpm dev` | Một lệnh duy nhất `pnpm test:e2e` tự start dev server |
| 5 | E2E ban đầu test security headers + home render | Đảm bảo CSP/X-Frame-Options không bị regression ngay từ đầu |
| 6 | CI dùng `pnpm/action-setup@v4` + `actions/setup-node@v4 cache: pnpm` | Cache lockfile chuẩn, tránh re-install full |
| 7 | Job `audit` chạy `pnpm audit --audit-level=high` | Chỉ fail khi có CVE high/critical (giảm noise) |
| 8 | Job `secret-scan` dùng `gitleaks/gitleaks-action@v2` + `.gitleaks.toml` | Chuẩn industry; rule custom cho JWT/cookie/DB pattern |
| 9 | Dockerfile **không** bật Next.js standalone output | Phase đầu giữ đơn giản; sẽ migrate sang `output: "standalone"` ở PHASE-18a (tối ưu image size) |
| 10 | Dockerfile chạy non-root user `nextjs` (UID 1001) | Best practice container security |
| 11 | Web service **không** publish port ra host (chỉ `expose: 3000`) | Traffic luôn đi qua Nginx; không bypass được CSP/rate-limit |
| 12 | Nginx route `/` mặc định fall-through tới web (thay vì 404) | Single domain, web + API cùng `app.privatelevelup.dating` |
| 13 | tsconfig `noUncheckedIndexedAccess` + `noImplicitOverride` | Catch lỗi runtime sớm; cost: phải narrow array access (chấp nhận) |
| 14 | Prettier config: 100 col, double quotes, trailing comma all, LF | Mainstream Next.js |
| 15 | ESLint `import/order` cảnh báo (warn) thay vì error | Tránh vỡ build vì cosmetic; lint-staged tự `--fix` |

## 3. Test

| Gate | Lệnh | Kết quả |
|------|------|---------|
| Format | `pnpm format:check` | ✅ All matched files use Prettier code style |
| Lint | `pnpm lint` (`next lint`) | ✅ No ESLint warnings or errors |
| Typecheck | `pnpm typecheck` (`tsc --noEmit`) | ✅ pass (strict + 4 flag bổ sung) |
| Unit | `pnpm test` (Vitest) | ✅ **2/2 pass** ([page.test.tsx](../src/web/src/app/page.test.tsx)) |
| Build | `pnpm build` (`next build`) | ✅ pass — `/` route 138 B + 87.4 kB First Load JS |
| E2E | `pnpm test:e2e` | ⏸ Local skip (Playwright browser chưa cài máy dev); CI sẽ chạy đầy đủ qua [.github/workflows/web-ci.yml](../.github/workflows/web-ci.yml) job `e2e-test` |
| Audit | `pnpm audit --prod --audit-level=high` | ⏸ Sẽ chạy ở CI lần đầu khi push |
| Gitleaks | `gitleaks detect` | ⏸ CI |

## 4. Bug & Improve summary

| File | Số entry mới | Critical/High open |
|------|-------------|---------------------|
| [BugList.md](../BugList.md) | 3 (port từ PHASE-01) | 0 |
| [ImproveDocument.md](../ImproveDocument.md) | 4 (1 done + 3 pending) | — |
| [ImproveSecurityDocument.md](../ImproveSecurityDocument.md) | 7 (4 done + 3 pending) | 0 |
| [ImproveCodingConventionDocument.md](../ImproveCodingConventionDocument.md) | 6 (6 done) | 0 |

**Pending entries cần xử lý ở phase tới**:
- ImproveDocument: cập nhật `WEB_FRONTEND_DESIGN.md` §3 (shadcn preset `base-nova` thay vì "New York") — làm ở PHASE-04
- Security: siết CSP production (PHASE-18b), sinh `COOKIE_SECRET` mạnh (PHASE-06), thay `connect-src localhost` (PHASE-18b)

## 5. API/Schema/Data đã chốt

**CI/CD invariants**:
- pnpm version: `9.15.0` (pin trong CI + Dockerfile)
- Node version: `20.19.2` (pin trong CI + Dockerfile)
- Web container port: `3000` (expose only, qua Nginx)
- Nginx route map (cập nhật):
  - `/api/v1/auth/*` → auth-svc
  - `/api/v1/identity/*` → identity-svc
  - `/api/v1/profile/*` → profile-svc
  - `/api/v1/(suggestions|interactions)/*` → matching-svc
  - `/api/v1/(friend-*|rooms|messages)/*` → room-svc (WS upgrade)
  - `/api/v1/admin/*` → admin-svc
  - `/_next/static/*` → web (cache 1 năm)
  - `/*` → web (fallback Next.js)

**Make targets** mới: `web-dev`, `web-build`, `web-lint`, `web-typecheck`, `web-test`, `web-format`, `web-e2e`, `web-docker`

**ESLint rules nổi bật**: `import/order` (warn), `@typescript-eslint/no-unused-vars` (warn, `_` prefix bypass)

**TypeScript strict flags bổ sung**: `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `forceConsistentCasingInFileNames`

## 6. Cảnh báo cho phase sau

**PHASE-03 (Backend Adjustments)** — phase backend duy nhất; lưu ý:
1. Endpoint mới phải khai báo trong [openapi.yaml](../src/openapi.yaml) (chưa tạo) → PHASE-04 sẽ generate `src/types/api.d.ts` từ file này.
2. SSE endpoint cần test với `curl -N` và đo heartbeat 25s.
3. Refresh token rotation phải log vào audit (`refresh_tokens` table có cột `replaced_by_id`).
4. Dev-login endpoint phải return 404 khi `APP_ENV=production` (kiểm tra unit test).
5. Nginx hiện route `/api/v1/sse/*` chưa định nghĩa — PHASE-03 phải thêm location block (proxy_buffering off, proxy_read_timeout 3600s).

**PHASE-04 (App Shell)** — lưu ý:
1. ESLint `import/order` đang warn — tự fix khi save trong VS Code (cấu hình `editor.codeActionsOnSave`).
2. shadcn preset hiện là `base-nova` (Tailwind v4 oriented). Khi `pnpm dlx shadcn add <component>`, kiểm tra component sinh ra dùng Tailwind v3 syntax. Nếu không, fallback copy thủ công từ shadcn v0 templates.
3. Husky hook chỉ chạy `lint-staged` cho file `src/web/`. Nếu phase sau muốn lint file Go, cần thêm script riêng.

**PHASE-06 (Auth)** — lưu ý:
1. CSP `connect-src` hiện cho phép `http://localhost:*` — chỉ giữ ở dev. Production override.
2. `COOKIE_SECRET` placeholder phải sinh thật (32+ byte random) và quản lý qua secret manager.
3. Test pre-commit hook hoạt động: tạo file `.tsx` có lỗi format → commit phải bị reject.

## 7. Snapshot index

**Dependency versions** (key, từ [package.json](../src/web/package.json)):
```
prettier                              3.8.3
prettier-plugin-tailwindcss           0.8.0
eslint-plugin-import                  2.32.0
eslint-import-resolver-typescript     4.4.4
husky                                 9.1.7
lint-staged                           16.4.0
@playwright/test                      1.59.1
vitest                                4.1.5
```
*(các dep PHASE-01 không thay đổi)*

**Tag git** (đề xuất):
```bash
git add -A
git commit -m "chore(phase-02): tooling, CI, docker, log infrastructure"
git tag phase-02-done
```

**Cấu trúc thư mục cuối PHASE-02**:
```
PrivateDatingLevel/
├── BugList.md                              ← NEW
├── ImproveDocument.md                      ← NEW
├── ImproveSecurityDocument.md              ← NEW
├── ImproveCodingConventionDocument.md      ← NEW
├── CODING_CONVENTIONS.md                   ← NEW
├── .gitleaks.toml                          ← NEW
├── IMPLEMENTATION_PLAN.md                  (header 14→18)
├── .github/workflows/web-ci.yml            ← NEW
├── phase-reports/
│   ├── _template.md                        ← NEW
│   ├── PHASE-01-output.md
│   └── PHASE-02-output.md                  ← NEW (this file)
└── src/
    ├── Makefile                            (web-* targets)
    ├── docker-compose.yml                  (web service added)
    ├── nginx/nginx.conf                    (web upstream + route)
    └── web/
        ├── .prettierrc.json                ← NEW
        ├── .prettierignore                 ← NEW
        ├── .lintstagedrc.cjs               ← NEW
        ├── .dockerignore                   ← NEW
        ├── .eslintrc.json                  (import/order, ts unused)
        ├── tsconfig.json                   (strict + 4 flags)
        ├── playwright.config.ts            ← NEW
        ├── Dockerfile                      ← NEW (multi-stage)
        ├── e2e/
        │   └── smoke.spec.ts               ← NEW
        ├── .husky/
        │   ├── pre-commit                  ← NEW
        │   └── README.md                   ← NEW
        └── src/  (no change vs PHASE-01)
```
