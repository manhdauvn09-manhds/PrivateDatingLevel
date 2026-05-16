package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
	fws "github.com/gofiber/websocket/v2"
	_ "github.com/go-sql-driver/mysql"
	"github.com/joho/godotenv"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/room-svc/internal/config"
	"github.com/privatedating/room-svc/internal/handler"
	"github.com/privatedating/room-svc/internal/middleware"
	"github.com/privatedating/room-svc/internal/repository"
	ws "github.com/privatedating/room-svc/internal/websocket"
)

func main() {
	_ = godotenv.Load()
	cfg := config.Load()
	if cfg.DBDSNDating == "" {
		log.Fatal("DB_DSN_DATING environment variable is required")
	}

	// MySQL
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
	log.Println("Connected to MySQL")

	// Redis
	opts, err := redis.ParseURL(cfg.RedisURL)
	if err != nil {
		log.Fatalf("failed to parse Redis URL: %v", err)
	}
	rdb := redis.NewClient(opts)
	if err := rdb.Ping(context.Background()).Err(); err != nil {
		log.Fatalf("Redis ping failed: %v", err)
	}
	log.Println("Connected to Redis")

	// Repos
	requestRepo := repository.NewRequestRepository(db)
	roomRepo := repository.NewRoomRepository(db, rdb)

	// WebSocket Hub
	hub := ws.NewHub(rdb)

	// Handlers
	roomHandler := handler.NewRoomHandler(requestRepo, roomRepo, hub)
	sseHandler := handler.NewSSEHandler(rdb)

	// Fiber
	app := fiber.New(fiber.Config{
		AppName:      "room-svc",
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		BodyLimit:    1 * 1024 * 1024, // PHASE-19-sec round-2: 1MB cap chat payload
		// PHASE-19-sec6: never leak raw err strings.
		ErrorHandler: func(c *fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			if fe, ok := err.(*fiber.Error); ok {
				code = fe.Code
			}
			return c.Status(code).JSON(fiber.Map{"error": "internal_error"})
		},
	})
	app.Use(recover.New())
	// PHASE-19-sec4: explicit log format excludes query string + body — avoids
	// accidentally logging tokens / passwords / PII appended as query params.
	app.Use(logger.New(logger.Config{
		Format: "[room-svc] ${time} | ${status} | ${latency} | ${method} ${path}\n",
	}))
	allowedOrigins := cfg.AllowedOrigins
	if allowedOrigins == "" {
		if cfg.AppEnv == "development" {
			// PHASE-03: allow Next.js dev server in addition to legacy localhost:*.
			allowedOrigins = "http://localhost:3000,http://localhost:*"
		} else {
			log.Fatal("CORS_ALLOWED_ORIGINS must be set in non-development environments")
		}
	}
	app.Use(cors.New(cors.Config{
		AllowOrigins:     allowedOrigins,
		AllowHeaders:     "Origin, Content-Type, Authorization, Cookie",
		AllowMethods:     "GET, POST, PUT, DELETE, OPTIONS",
		AllowCredentials: true,
	}))

	// PHASE-19-sec: resolve real client IP (CF-Connecting-IP / XFF) before any
	// rate-limit or audit code runs. Order matters — must precede rate-limit.
	app.Use(middleware.RealIP())
	// PHASE-19-sec: global soft cap 30 req/s per IP across room-svc; tighter
	// per-route limits apply on hot endpoints (send message + vote).
	app.Use(middleware.RateLimit(rdb, 30, time.Second))

	jwtMiddleware := middleware.NewJWTMiddleware(cfg.JWTPublicKeyPath)

	// PHASE-19-sec3+db: trimmed response + ping DB (k8s readiness probe).
	// 3s ping budget absorbs a TLS reconnect after Vultr's idle reap; 1s
	// used to flap the healthcheck during quiet hours because the pool was
	// empty (SetConnMaxIdleTime=2m) and a fresh TLS handshake to the cloud
	// DB exceeded the 1s budget. Real-traffic queries stay sub-100ms.
	app.Get("/health", func(c *fiber.Ctx) error {
		pctx, cancel := context.WithTimeout(c.UserContext(), 3*time.Second)
		defer cancel()
		if err := db.PingContext(pctx); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"status": "degraded"})
		}
		return c.JSON(fiber.Map{"status": "ok"})
	})

	// WebSocket route
	// PHASE-19-sec round-2: explicit Origin allowlist + bounded buffers — chống CSWSH + idle DoS.
	var wsOrigins []string
	for _, o := range strings.Split(allowedOrigins, ",") {
		if o = strings.TrimSpace(o); o != "" && o != "*" {
			wsOrigins = append(wsOrigins, o)
		}
	}
	wsConfig := fws.Config{
		Origins:         wsOrigins,
		ReadBufferSize:  4 * 1024,
		WriteBufferSize: 4 * 1024,
	}
	app.Get("/ws", jwtMiddleware.WSUpgradeMiddleware, fws.New(roomHandler.HandleWebSocket, wsConfig))

	api := app.Group("/api/v1", jwtMiddleware.Authenticate)

	// Server-Sent Events — notifications stream (PHASE-03).
	api.Get("/sse/notifications", sseHandler.Stream)

	// Friend requests
	// PHASE-19-sec8: idempotency dedup for the create endpoint (most-spammed mutation).
	api.Post("/friend-requests", middleware.IdempotencyKey(rdb), roomHandler.SendRequest)
	api.Get("/friend-requests/incoming", roomHandler.GetIncomingRequests)
	api.Get("/friend-requests/sent", roomHandler.GetSentRequests)
	api.Put("/friend-requests/:requestID/accept", roomHandler.AcceptRequest)
	api.Put("/friend-requests/:requestID/decline", roomHandler.DeclineRequest)
	api.Delete("/friend-requests/:requestID", roomHandler.CancelRequest)

	// Friend rooms
	api.Get("/friend-rooms", roomHandler.GetMyRooms)
	api.Get("/friend-rooms/active", roomHandler.GetActiveFriends)
	api.Get("/friend-rooms/:roomID", roomHandler.GetRoom)
	api.Get("/friend-rooms/:roomID/messages", roomHandler.GetMessages)
	// PHASE-19-sec: tighter cap on write paths to slow spam / brute commit.
	// PHASE-19-sec8: + idempotency dedup so retried requests don't duplicate msgs.
	api.Post("/friend-rooms/:roomID/messages",
		middleware.IdempotencyKey(rdb),
		middleware.RateLimit(rdb, 5, time.Second), roomHandler.SendMessage)
	api.Post("/friend-rooms/:roomID/vote",
		middleware.RateLimit(rdb, 2, 10*time.Second), roomHandler.SubmitLevelVote)
	api.Delete("/friend-rooms/:roomID", roomHandler.CloseRoom)

	// Graceful shutdown
	go func() {
		port := fmt.Sprintf(":%s", cfg.AppPort)
		log.Printf("room-svc listening on %s", port)
		if err := app.Listen(port); err != nil {
			log.Fatalf("failed to start server: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down room-svc...")
	_ = app.ShutdownWithTimeout(10 * time.Second)
}
