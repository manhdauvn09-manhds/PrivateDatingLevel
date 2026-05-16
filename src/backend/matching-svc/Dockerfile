# =============================================================================
# matching-svc — Multi-stage Dockerfile
# Stages: development (Air hot-reload) | builder | production
# =============================================================================

FROM golang:1.22-alpine AS development
RUN apk --no-cache add ca-certificates tzdata git curl
RUN go install github.com/air-verse/air@v1.61.7
WORKDIR /app
COPY go.mod go.sum* ./
RUN go mod download
EXPOSE 8004
CMD ["air", "-c", ".air.toml"]

FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY . .
RUN go mod tidy
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o matching-svc ./cmd/server/main.go

FROM alpine:3.19 AS production
# PHASE-19-sec4: nonroot user 10001.
RUN apk --no-cache add ca-certificates tzdata wget && \
    addgroup -S -g 10001 app && adduser -S -u 10001 -G app app
WORKDIR /app
COPY --from=builder --chown=app:app /app/matching-svc .
RUN mkdir -p /secrets && chown -R app:app /secrets /app
USER 10001:10001
EXPOSE 8004
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8004/health || exit 1
# Note: 127.0.0.1 (IPv4) not localhost — Fiber binds IPv4-only on 0.0.0.0,
# and busybox wget resolves `localhost` to ::1 first, getting connection
# refused even though the service is up.
CMD ["./matching-svc"]
