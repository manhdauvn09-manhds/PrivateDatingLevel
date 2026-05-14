package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	_ "github.com/go-sql-driver/mysql"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/identity-svc/internal/config"
	"github.com/privatedating/identity-svc/internal/handler"
	"github.com/privatedating/identity-svc/internal/middleware"
	"github.com/privatedating/identity-svc/internal/repository"
)

func main() {
	// ── Configuration ────────────────────────────────────────────────────────
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}

	// ── Database ─────────────────────────────────────────────────────────────
	db, err := openMySQL(cfg)
	if err != nil {
		log.Fatalf("mysql: %v", err)
	}
	defer db.Close()

	// ── Redis ─────────────────────────────────────────────────────────────────
	rdb := redis.NewClient(&redis.Options{
		Addr:     cfg.RedisAddr,
		Password: cfg.RedisPassword,
		DB:       cfg.RedisDB,
	})
	defer rdb.Close()

	if err = pingRedis(rdb); err != nil {
		log.Fatalf("redis: %v", err)
	}
	log.Printf("redis connected at %s", cfg.RedisAddr)

	// ── Repositories ─────────────────────────────────────────────────────────
	identityRepo := repository.NewIdentityRepo(db)

	// ── JWT Middleware ────────────────────────────────────────────────────────
	jwtAuth, err := middleware.NewJWTAuth(cfg.JWTPublicKeyPath)
	if err != nil {
		log.Fatalf("jwt middleware: %v", err)
	}

	// ── Fiber App ─────────────────────────────────────────────────────────────
	app := fiber.New(fiber.Config{
		AppName:      "identity-svc",
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		BodyLimit:    256 * 1024, // PHASE-19-sec round-2: 256KB cap.
		ErrorHandler: func(c *fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			if fe, ok := err.(*fiber.Error); ok {
				code = fe.Code
			}
			// Never expose raw error messages to clients.
			return c.Status(code).JSON(fiber.Map{"error": "internal_error"})
		},
	})

	// Global middleware.
	app.Use(recover.New())
	app.Use(logger.New(logger.Config{
		Format: "[identity-svc] ${time} | ${status} | ${latency} | ${method} ${path}\n",
	}))

	allowedOrigins := cfg.AllowedOrigins
	if allowedOrigins == "" {
		if cfg.AppEnv == "development" {
			allowedOrigins = "http://localhost:*"
		} else {
			log.Fatal("CORS_ALLOWED_ORIGINS must be set in non-development environments")
		}
	}
	app.Use(cors.New(cors.Config{
		AllowOrigins: allowedOrigins,
		AllowHeaders: "Origin, Content-Type, Accept, Authorization",
		AllowMethods: "GET,POST,PUT,DELETE,OPTIONS",
	}))
	// PHASE-19-sec round-2: real-IP + global rate limit.
	app.Use(middleware.RealIP())
	app.Use(middleware.RateLimit(rdb, 15, time.Second))

	// ── Routes ────────────────────────────────────────────────────────────────
	identityHandler := handler.NewIdentityHandler(identityRepo)
	identityHandler.RegisterRoutes(app, jwtAuth)

	// ── Graceful Shutdown ─────────────────────────────────────────────────────
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)

	go func() {
		addr := fmt.Sprintf(":%d", cfg.Port)
		log.Printf("identity-svc listening on %s", addr)
		if err := app.Listen(addr); err != nil {
			log.Fatalf("server error: %v", err)
		}
	}()

	<-quit
	log.Println("shutting down identity-svc…")
	if err := app.Shutdown(); err != nil {
		log.Printf("shutdown error: %v", err)
	}
	log.Println("identity-svc stopped")
}

// openMySQL opens and validates a MySQL connection pool.
func openMySQL(cfg *config.Config) (*sql.DB, error) {
	db, err := sql.Open("mysql", cfg.DSN())
	if err != nil {
		return nil, fmt.Errorf("sql.Open: %w", err)
	}

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)
	db.SetConnMaxIdleTime(2 * time.Minute) // PHASE-19-db: reap idle conn sau 2m

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err = db.PingContext(ctx); err != nil {
		return nil, fmt.Errorf("db.Ping: %w", err)
	}

	log.Printf("mysql connected: %s/%s", cfg.DBHost, cfg.DBName)
	return db, nil
}

// pingRedis verifies the Redis connection with a short deadline.
func pingRedis(rdb *redis.Client) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return rdb.Ping(ctx).Err()
}
