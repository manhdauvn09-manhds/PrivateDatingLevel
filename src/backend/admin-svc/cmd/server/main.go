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

	"github.com/privatedating/admin-svc/internal/config"
	"github.com/privatedating/admin-svc/internal/handler"
	"github.com/privatedating/admin-svc/internal/middleware"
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
	// PHASE-19-db: bump từ 10/5 → 15/8 — admin reports list 50 row hay blocking.
	db.SetMaxOpenConns(15)
	db.SetMaxIdleConns(8)
	db.SetConnMaxLifetime(5 * time.Minute)
	db.SetConnMaxIdleTime(2 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		log.Fatalf("DB ping failed: %v", err)
	}
	log.Println("admin-svc: connected to MySQL")

	jwtMW := middleware.NewJWTMiddleware(cfg.JWTPublicKeyPath, db)
	adminHandler := handler.NewAdminHandler(db)

	app := fiber.New(fiber.Config{
		AppName:      "admin-svc",
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		BodyLimit:    1 * 1024 * 1024, // PHASE-19-sec round-2.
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
		Format: "[admin-svc] ${time} | ${status} | ${latency} | ${method} ${path}\n",
	}))

	// Configure CORS from env; never allow '*' in production.
	allowedOrigins := cfg.AllowedOrigins
	if allowedOrigins == "" {
		if os.Getenv("APP_ENV") == "development" {
			allowedOrigins = "http://localhost:*"
		} else {
			log.Fatal("CORS_ALLOWED_ORIGINS must be set in non-development environments")
		}
	}
	app.Use(cors.New(cors.Config{
		AllowOrigins: allowedOrigins,
		AllowHeaders: "Origin, Content-Type, Authorization",
		AllowMethods: "GET, POST, PUT, DELETE, OPTIONS",
	}))
	// PHASE-19-sec round-2: real-IP middleware. Rate-limit deferred (no Redis in admin-svc;
	// nginx allowlist + JWT + DB-level is_admin check already provide layered control).
	app.Use(middleware.RealIP())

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

	api := app.Group("/api/v1", jwtMW.Authenticate)

	// User-facing report endpoints — requires valid JWT (any authenticated user).
	api.Post("/reports", adminHandler.CreateReport)
	api.Get("/reports/mine", adminHandler.GetMyReports)

	// Admin-only endpoints — requires valid JWT AND is_admin = 1 in DB.
	admin := api.Group("/admin", jwtMW.RequireAdmin)
	admin.Get("/dashboard", adminHandler.GetDashboard)
	admin.Get("/reports", adminHandler.ListReports)
	admin.Put("/reports/:reportID/resolve", adminHandler.ResolveReport)
	admin.Post("/actions", adminHandler.TakeAction)

	go func() {
		port := fmt.Sprintf(":%s", cfg.AppPort)
		log.Printf("admin-svc listening on %s", port)
		if err := app.Listen(port); err != nil {
			log.Fatalf("failed to start server: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down admin-svc...")
	_ = app.ShutdownWithTimeout(10 * time.Second)
}
