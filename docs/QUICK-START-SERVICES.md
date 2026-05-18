# Quick Start: Adding a New Microservice

This guide provides templates and step-by-step instructions for adding a new microservice to the PLD platform.

## Service Architecture

All PLD microservices follow this pattern:
- **Framework:** Go with Gin or Fiber web framework
- **Port:** 8001-8006 (assign next available)
- **Database:** PostgreSQL (dating_zone or identity_zone)
- **Auth:** RS256 JWT via Bearer token (except /health)
- **Configuration:** Environment variables (.env)
- **Logging:** Structured JSON logs (for aggregation)

## Step 1: Create Service Directory

```bash
mkdir -p src/backend/your-svc/{internal,cmd}
cd src/backend/your-svc

# Create directory structure
mkdir -p internal/{config,handler,middleware,model,repository,service}
```

## Step 2: Go Module Setup

Create `go.mod`:

```go
module github.com/privatedating/your-svc

go 1.21

require (
    github.com/gin-gonic/gin v1.9.1
    github.com/google/uuid v1.3.0
    github.com/jackc/pgx/v5 v5.4.1
)
```

Run:
```bash
go mod tidy
```

## Step 3: Main Entry Point

Create `cmd/main.go`:

```go
package main

import (
	"log"
	"your-svc/internal/config"
	"your-svc/internal/handler"
	"github.com/gin-gonic/gin"
)

func main() {
	cfg := config.LoadConfig()
	
	router := gin.Default()
	
	// Health check (no auth required)
	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{
			"status":  "ok",
			"service": "your-svc",
			"time":    time.Now().UTC().Format(time.RFC3339),
		})
	})
	
	// Initialize handlers
	h := handler.NewYourHandler(cfg)
	
	// Register routes
	api := router.Group("/api/v1")
	api.GET("/your-endpoint", h.GetYourData)
	api.POST("/your-endpoint", h.CreateYourData)
	
	// Start server
	if err := router.Run(":" + cfg.Port); err != nil {
		log.Fatal(err)
	}
}
```

## Step 4: Configuration

Create `internal/config/config.go`:

```go
package config

import (
	"fmt"
	"os"
)

type Config struct {
	Port            string
	DBHost          string
	DBPort          string
	DBUser          string
	DBPassword      string
	DBName          string
	JWTPublicKey    string
	LogLevel        string
}

func LoadConfig() *Config {
	return &Config{
		Port:         getEnv("PORT", "8007"),
		DBHost:       getEnv("DB_HOST", "localhost"),
		DBPort:       getEnv("DB_PORT", "5432"),
		DBUser:       getEnv("DB_USER", "postgres"),
		DBPassword:   getEnv("DB_PASSWORD", ""),
		DBName:       getEnv("DB_NAME", "dating_zone"),
		JWTPublicKey: getEnv("JWT_PUBLIC_KEY", ""),
		LogLevel:     getEnv("LOG_LEVEL", "info"),
	}
}

func getEnv(key, defaultVal string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultVal
}
```

## Step 5: Authentication Middleware

Create `internal/middleware/auth.go`:

```go
package middleware

import (
	"net/http"
	"strings"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

const ContextKeyUserID = "user_id"

func RequireAuth(publicKey interface{}) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "missing_auth"})
			c.Abort()
			return
		}

		parts := strings.Split(authHeader, " ")
		if len(parts) != 2 || parts[0] != "Bearer" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid_auth"})
			c.Abort()
			return
		}

		token, err := jwt.Parse(parts[1], func(token *jwt.Token) (interface{}, error) {
			return publicKey, nil
		})

		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "invalid_token"})
			c.Abort()
			return
		}

		claims := token.Claims.(jwt.MapClaims)
		userID := claims["sub"].(string)
		c.Set(ContextKeyUserID, userID)
		c.Next()
	}
}
```

## Step 6: Handler Template

Create `internal/handler/your_handler.go`:

```go
package handler

import (
	"net/http"
	"your-svc/internal/config"
	"your-svc/internal/model"
	"your-svc/internal/service"
	"github.com/gin-gonic/gin"
)

type YourHandler struct {
	cfg     *config.Config
	service *service.YourService
}

func NewYourHandler(cfg *config.Config) *YourHandler {
	return &YourHandler{
		cfg:     cfg,
		service: service.NewYourService(cfg),
	}
}

func (h *YourHandler) GetYourData(c *gin.Context) {
	// Extract user_id from middleware
	userID, _ := c.Get("user_id")
	
	// Fetch data
	data, err := h.service.FetchData(c.Request.Context(), userID.(string))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "fetch_failed"})
		return
	}
	
	c.JSON(http.StatusOK, data)
}

func (h *YourHandler) CreateYourData(c *gin.Context) {
	var req model.CreateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_request"})
		return
	}

	userID, _ := c.Get("user_id")
	result, err := h.service.CreateData(c.Request.Context(), userID.(string), req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "create_failed"})
		return
	}

	c.JSON(http.StatusCreated, result)
}
```

## Step 7: Database Models

Create `internal/model/model.go`:

```go
package model

type CreateRequest struct {
	Field1 string `json:"field1" binding:"required"`
	Field2 string `json:"field2"`
}

type Response struct {
	ID    string `json:"id"`
	Field1 string `json:"field1"`
	Field2 string `json:"field2"`
}
```

## Step 8: Dockerfile

Create `Dockerfile`:

```dockerfile
# Build stage
FROM golang:1.21-alpine AS builder

WORKDIR /app
COPY . .

RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -o your-svc ./cmd/main.go

# Runtime stage
FROM alpine:latest

RUN apk --no-cache add ca-certificates
WORKDIR /root/

COPY --from=builder /app/your-svc .

EXPOSE 8007
CMD ["./your-svc"]
```

## Step 9: Add to Docker Compose

Edit `docker-compose.yml`:

```yaml
your-svc:
  build:
    context: ./src/backend/your-svc
    dockerfile: Dockerfile
  ports:
    - "8007:8007"
  environment:
    PORT: "8007"
    DB_HOST: postgres
    DB_USER: postgres
    DB_PASSWORD: ${DB_PASSWORD}
    DB_NAME: dating_zone
    JWT_PUBLIC_KEY: ${JWT_PUBLIC_KEY}
  depends_on:
    postgres:
      condition: service_healthy
    redis:
      condition: service_healthy
  networks:
    - dating-network
  healthcheck:
    test: ["CMD", "curl", "-f", "http://localhost:8007/health"]
    interval: 30s
    timeout: 10s
    retries: 3
```

## Step 10: Database Migrations

Create `migrations/001_create_your_tables.sql`:

```sql
-- Create table for your service
CREATE TABLE IF NOT EXISTS your_data (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    field1 VARCHAR(255) NOT NULL,
    field2 TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- Create indexes
CREATE INDEX idx_your_data_user_id ON your_data(user_id);
CREATE INDEX idx_your_data_created_at ON your_data(created_at);
```

Run migrations:
```bash
psql -U postgres -d dating_zone -f migrations/001_create_your_tables.sql
```

## Step 11: Environment Variables

Add to `.env`:

```env
# Your Service
YOUR_SVC_PORT=8007
YOUR_SVC_LOG_LEVEL=info
```

## Step 12: Testing

Create `internal/handler/your_handler_test.go`:

```go
package handler

import (
	"testing"
	"github.com/stretchr/testify/assert"
)

func TestGetYourData(t *testing.T) {
	// Setup
	cfg := &config.Config{...}
	handler := NewYourHandler(cfg)
	
	// Test
	// ... test implementation
	
	// Assert
	// ... assertions
}
```

## Step 13: Deploy

```bash
# Build the service
docker-compose up -d your-svc

# Verify health
curl http://localhost:8007/health

# Check logs
docker logs your-svc
```

## Checklist

- ☐ Directory structure created
- ☐ go.mod and go.sum generated
- ☐ Config loading implemented
- ☐ Authentication middleware integrated
- ☐ Health endpoint implemented
- ☐ Handlers for endpoints created
- ☐ Database models defined
- ☐ Dockerfile created and tested locally
- ☐ docker-compose.yml updated
- ☐ Migrations created and tested
- ☐ .env variables added
- ☐ Unit tests written
- ☐ Service added to docker-compose
- ☐ Health check verified
- ☐ Logs reviewed for errors
- ☐ Documentation updated

## Common Issues

**Issue:** `Connection refused on database`
- **Solution:** Ensure postgres service is healthy: `docker ps` and `docker logs postgres`

**Issue:** `JWT validation fails`
- **Solution:** Verify JWT_PUBLIC_KEY env var matches auth-svc (should be same key)

**Issue:** `Module not found errors`
- **Solution:** Run `go mod tidy` to sync dependencies

**Issue:** `Port already in use`
- **Solution:** Change port in Dockerfile EXPOSE and docker-compose.yml

## References

- [Gin Framework Documentation](https://github.com/gin-gonic/gin)
- [PostgreSQL Driver](https://github.com/jackc/pgx)
- [JWT Go Library](https://github.com/golang-jwt/jwt)
- [PLD Complete Reference](/docs/PLD-Complete-Reference.html)
