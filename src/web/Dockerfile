# syntax=docker/dockerfile:1.7
# =============================================================================
# Private LevelUp — Web (Next.js 14) — multi-stage Dockerfile
# Build context = src/web/
# =============================================================================

ARG NODE_VERSION=20.19.2

# -----------------------------------------------------------------------------
# Stage 1 — deps: install pnpm + node_modules from lockfile (no source)
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Use pinned pnpm via corepack (network call once)
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prefer-offline

# -----------------------------------------------------------------------------
# Stage 2 — builder: compile Next.js for production
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN pnpm build

# -----------------------------------------------------------------------------
# Stage 3 — production (alias: runner): minimal runtime image
# `production` name aligned with Go svc Dockerfiles for consistent compose targets.
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS production
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Non-root user
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# Copy minimal artefacts (use Next.js standalone output if enabled — fallback below)
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/ || exit 1
# Note: 127.0.0.1 (IPv4) — Next.js binds IPv4 only when started with -H 0.0.0.0,
# so a `localhost` probe in busybox wget resolves to ::1 first and gets
# connection refused, marking the container unhealthy even though it serves
# requests correctly on the published IPv4 address.

CMD ["node_modules/.bin/next", "start", "-p", "3000", "-H", "0.0.0.0"]
