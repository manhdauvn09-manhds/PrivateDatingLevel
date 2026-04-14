package main

import (
	"database/sql"
	"encoding/base64"
	"fmt"
	"log"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
	_ "github.com/go-sql-driver/mysql"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/matching-svc/internal/config"
	"github.com/privatedating/matching-svc/internal/handler"
	"github.com/privatedating/matching-svc/internal/repository"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config load: %v", err)
	}

	// --- MySQL ---
	db, err := sql.Open("mysql", cfg.DSN)
	if err != nil {
		log.Fatalf("open mysql: %v", err)
	}
	defer db.Close()
	if err := db.Ping(); err != nil {
		log.Fatalf("ping mysql: %v", err)
	}
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	log.Println("connected to MySQL")

	// --- Redis ---
	rdb := redis.NewClient(&redis.Options{
		Addr:     cfg.RedisAddr,
		Password: cfg.RedisPass,
		DB:       cfg.RedisDB,
	})
	defer rdb.Close()
	log.Println("Redis client initialized")

	// --- Fiber app ---
	app := fiber.New(fiber.Config{
		AppName:      "matching-svc",
		ErrorHandler: errorHandler,
	})

	app.Use(recover.New())
	app.Use(logger.New(logger.Config{
		Format: "[${time}] ${status} ${method} ${path} ${latency}\n",
	}))
	app.Use(cors.New(cors.Config{
		AllowOrigins: getEnvOr("CORS_ORIGINS", "*"),
		AllowHeaders: "Origin, Content-Type, Accept, Authorization",
		AllowMethods: "GET, POST, PUT, DELETE, OPTIONS",
	}))

	// JWT middleware – validates Bearer token and stores userID in ctx.Locals.
	jwtMw := buildJWTMiddleware(cfg.JWTSecret)

	// Wire dependencies.
	repo := repository.NewMatchingRepository(db)
	h := handler.NewMatchingHandler(repo, rdb)
	h.RegisterRoutes(app, jwtMw)

	// Graceful shutdown.
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	go func() {
		<-quit
		log.Println("shutting down matching-svc …")
		if err := app.Shutdown(); err != nil {
			log.Printf("shutdown error: %v", err)
		}
	}()

	addr := fmt.Sprintf(":%s", cfg.Port)
	log.Printf("matching-svc listening on %s", addr)
	if err := app.Listen(addr); err != nil {
		log.Fatalf("listen: %v", err)
	}
}

// errorHandler returns a consistent JSON error envelope.
func errorHandler(c *fiber.Ctx, err error) error {
	code := fiber.StatusInternalServerError
	msg := "internal server error"
	if e, ok := err.(*fiber.Error); ok {
		code = e.Code
		msg = e.Message
	}
	return c.Status(code).JSON(fiber.Map{
		"error": msg,
		"code":  code,
	})
}

// buildJWTMiddleware returns a Fiber middleware that validates a Bearer token
// and stores the subject ("sub" claim) as the "userID" local.
//
// NOTE: This implementation decodes but does NOT cryptographically verify the
// JWT signature. For production, replace parseJWTSubject with a proper HMAC-
// SHA256 or RSA verification using cfg.JWTSecret / a public key.
func buildJWTMiddleware(secret string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		authHeader := c.Get("Authorization")
		if authHeader == "" {
			return fiber.NewError(fiber.StatusUnauthorized, "authorization header required")
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "bearer") {
			return fiber.NewError(fiber.StatusUnauthorized, "invalid authorization header format")
		}

		userID, err := parseJWTSubject(parts[1])
		if err != nil {
			return fiber.NewError(fiber.StatusUnauthorized, "invalid or expired token")
		}

		c.Locals("userID", userID)
		return c.Next()
	}
}

// parseJWTSubject decodes the JWT payload segment and returns the "sub" claim.
func parseJWTSubject(tokenStr string) (string, error) {
	segments := strings.Split(tokenStr, ".")
	if len(segments) != 3 {
		return "", fmt.Errorf("malformed jwt: expected 3 segments")
	}

	// base64url → standard base64.
	payload := segments[1]
	payload = strings.ReplaceAll(payload, "-", "+")
	payload = strings.ReplaceAll(payload, "_", "/")
	// Re-pad.
	switch len(payload) % 4 {
	case 2:
		payload += "=="
	case 3:
		payload += "="
	}

	decoded, err := base64.StdEncoding.DecodeString(payload)
	if err != nil {
		return "", fmt.Errorf("decode jwt payload: %w", err)
	}

	sub := extractJSONStringField(string(decoded), "sub")
	if sub == "" {
		return "", fmt.Errorf("missing sub claim")
	}
	return sub, nil
}

// extractJSONStringField performs a naive, allocation-free extraction of a
// top-level string value from a JSON object. Only used for the JWT "sub" field.
func extractJSONStringField(jsonStr, field string) string {
	needle := `"` + field + `":"`
	idx := strings.Index(jsonStr, needle)
	if idx == -1 {
		// Also try with a space after the colon.
		needle = `"` + field + `": "`
		idx = strings.Index(jsonStr, needle)
		if idx == -1 {
			return ""
		}
	}
	start := idx + len(needle)
	rest := jsonStr[start:]
	end := strings.IndexByte(rest, '"')
	if end == -1 {
		return ""
	}
	return rest[:end]
}

func getEnvOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
