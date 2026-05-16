# =============================================================================
# auth-svc — Multi-stage Dockerfile
# Stages: development (Air hot-reload) | builder | production
# =============================================================================

# ── Stage: development (hot-reload with Air) ─────────────────────────────────
FROM golang:1.22-alpine AS development
RUN apk --no-cache add ca-certificates tzdata git curl
# Install Air for hot-reload
RUN go install github.com/air-verse/air@v1.61.7
WORKDIR /app
# Pre-download dependencies (cached unless go.mod/go.sum change)
COPY go.mod go.sum* ./
RUN go mod download
EXPOSE 8001
CMD ["air", "-c", ".air.toml"]

# ── Stage: builder (compile production binary) ────────────────────────────────
FROM golang:1.22-alpine AS builder
RUN apk --no-cache add ca-certificates
WORKDIR /app
COPY . .
RUN go mod tidy
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o auth-svc ./cmd/server/main.go

# ── Stage: production (minimal runtime image) ────────────────────────────────
FROM alpine:3.19 AS production
# PHASE-19-sec4: nonroot user 10001 (drop CAP_NET_BIND_SERVICE etc).
RUN apk --no-cache add ca-certificates tzdata wget && \
    addgroup -S -g 10001 app && adduser -S -u 10001 -G app app
WORKDIR /app
COPY --from=builder --chown=app:app /app/auth-svc .
RUN mkdir -p /secrets && chown -R app:app /secrets /app
USER 10001:10001
EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8001/health || exit 1
# 127.0.0.1 (IPv4) is consistent with the other svc Dockerfiles — gin
# happens to dual-stack listen so `localhost` works here, but matching the
# Fiber svcs keeps every healthcheck following the same rule.
CMD ["./auth-svc"]
