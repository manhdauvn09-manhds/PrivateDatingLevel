# =============================================================================
# identity-svc — Multi-stage Dockerfile
# Stages: development (Air hot-reload) | builder | production
# =============================================================================

FROM golang:1.22-alpine AS development
RUN apk --no-cache add ca-certificates tzdata git curl
RUN go install github.com/air-verse/air@v1.61.7
WORKDIR /app
COPY go.mod go.sum* ./
RUN go mod download
EXPOSE 8002
CMD ["air", "-c", ".air.toml"]

FROM golang:1.22-alpine AS builder
RUN apk add --no-cache git ca-certificates tzdata
WORKDIR /app
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
    go build -trimpath -ldflags="-w -s" -o /identity-svc ./cmd/server/main.go

FROM scratch AS production
# PHASE-19-sec4: scratch image — run as numeric UID 10001 (no /etc/passwd needed).
COPY --from=builder /usr/share/zoneinfo /usr/share/zoneinfo
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=builder /identity-svc /identity-svc
USER 10001:10001
EXPOSE 8002
ENTRYPOINT ["/identity-svc"]
