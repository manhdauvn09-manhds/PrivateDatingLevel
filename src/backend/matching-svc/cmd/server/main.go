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

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
	_ "github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/matching-svc/internal/config"
	"github.com/privatedating/matching-svc/internal/handler"
	"github.com/privatedating/matching-svc/internal/middleware"
	"github.com/privatedating/matching-svc/internal/repository"
	"github.com/privatedating/matching-svc/internal/service"
)

func main() {
	_ = godotenv.Load()
	cfg := config.Load()

	if cfg.DBDSNDating == "" {
		log.Fatal("DB_DSN_DATING environment variable is required")
	}

	db, err := sql.Open("mysql", cfg.DBDSNDating)
	if err != nil {
		log.Fatalf("failed to open DB: %v", err)
	}
	defer db.Close()
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)
	db.SetConnMaxIdleTime(2 * time.Minute) // PHASE-19-db: reap idle conn sau 2m

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		log.Fatalf("DB ping failed: %v", err)
	}
	log.Println("matching-svc: connected to MySQL")

	opts, err := redis.ParseURL(cfg.RedisURL)
	if err != nil {
		log.Fatalf("failed to parse Redis URL: %v", err)
	}
	rdb := redis.NewClient(opts)
	if err := rdb.Ping(context.Background()).Err(); err != nil {
		log.Fatalf("Redis ping failed: %v", err)
	}
	log.Println("matching-svc: connected to Redis")

	matchingRepo := repository.NewMatchingRepository(db)
	scoringSvc := service.NewScoringService(db)
	matchingHandler := handler.NewMatchingHandler(matchingRepo, scoringSvc, rdb)

	app := fiber.New(fiber.Config{
		AppName:      "matching-svc",
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		BodyLimit:    256 * 1024, // PHASE-19-sec round-2.
		// PHASE-19-sec6: generic error response.
		ErrorHandler: func(c *fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			if fe, ok := err.(*fiber.Error); ok {
				code = fe.Code
			}
			return c.Status(code).JSON(fiber.Map{"error": "internal_error"})
		},
	})
	app.Use(recover.New())
	// PHASE-19-sec4: log format excludes query string + body.
	app.Use(logger.New(logger.Config{
		Format: "[matching-svc] ${time} | ${status} | ${latency} | ${method} ${path}\n",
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
		AllowHeaders: "Origin, Content-Type, Authorization",
		AllowMethods: "GET, POST, OPTIONS",
	}))
	// PHASE-19-sec round-2: real-IP + rate limit.
	app.Use(middleware.RealIP())
	app.Use(middleware.RateLimit(rdb, 20, time.Second))

	jwtMiddleware := middleware.NewJWTMiddleware(cfg.JWTPublicKeyPath)

	// PHASE-19-sec3+db: trimmed + DB ping cho k8s readiness.
	// 3s ping budget absorbs a TLS reconnect to Vultr after idle reap;
	// 1s flapped during quiet hours when the pool was empty.
	app.Get("/health", func(c *fiber.Ctx) error {
		pctx, cancel := context.WithTimeout(c.UserContext(), 3*time.Second)
		defer cancel()
		if err := db.PingContext(pctx); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"status": "degraded"})
		}
		return c.JSON(fiber.Map{"status": "ok"})
	})

	api := app.Group("/api/v1", jwtMiddleware.Authenticate)
	api.Get("/suggestions", matchingHandler.GetSuggestions)
	api.Post("/suggestions/refresh", matchingHandler.RefreshSuggestions)
	api.Post("/interactions/like", matchingHandler.LikeUser)
	api.Post("/interactions/skip", matchingHandler.SkipUser)
	api.Post("/interactions/dismiss", matchingHandler.DismissUser)

	go func() {
		port := fmt.Sprintf(":%s", cfg.AppPort)
		log.Printf("matching-svc listening on %s", port)
		if err := app.Listen(port); err != nil {
			log.Fatalf("failed to start server: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down matching-svc...")
	_ = app.ShutdownWithTimeout(10 * time.Second)
}
