# =============================================================================
# profile-svc — Multi-stage Dockerfile
# Stages: development (Air hot-reload) | builder | production
# =============================================================================

FROM golang:1.22-alpine AS development
RUN apk --no-cache add ca-certificates tzdata git curl
RUN go install github.com/air-verse/air@v1.61.7
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
EXPOSE 8003
CMD ["air", "-c", ".air.toml"]

FROM golang:1.22-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o profile-svc ./cmd/server/main.go

FROM alpine:3.19 AS production
RUN apk --no-cache add ca-certificates tzdata
WORKDIR /app
COPY --from=builder /app/profile-svc .
RUN mkdir -p /secrets
EXPOSE 8003
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:8003/health || exit 1
CMD ["./profile-svc"]
