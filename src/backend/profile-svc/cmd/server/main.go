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
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/profile-svc/internal/config"
	"github.com/privatedating/profile-svc/internal/handler"
	"github.com/privatedating/profile-svc/internal/middleware"
	"github.com/privatedating/profile-svc/internal/repository"
	"github.com/privatedating/profile-svc/internal/service"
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

	// MinIO
	minioClient, err := minio.New(cfg.MinioEndpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(cfg.MinioAccessKey, cfg.MinioSecretKey, ""),
		Secure: cfg.MinioSecure,
	})
	if err != nil {
		log.Fatalf("failed to init MinIO client: %v", err)
	}
	// Ensure bucket exists with explicit PRIVATE policy.
	// PHASE-19-sec4: MakeBucket default may leave the bucket reachable via direct
	// MinIO endpoint if MINIO_BROWSER or anon policies are on. Force-set an
	// empty (deny-all) bucket policy so reads MUST go through presigned URLs.
	bucketExists, err := minioClient.BucketExists(context.Background(), cfg.MinioBucket)
	if err != nil || !bucketExists {
		if mkErr := minioClient.MakeBucket(context.Background(), cfg.MinioBucket, minio.MakeBucketOptions{}); mkErr != nil {
			log.Printf("warning: could not create MinIO bucket: %v", mkErr)
		} else {
			log.Printf("Created MinIO bucket: %s", cfg.MinioBucket)
		}
	}
	// Explicit deny-all bucket policy. Anonymous reads MUST fail; only presigned
	// URLs (signed by app-tier service key) can fetch objects.
	denyAllPolicy := fmt.Sprintf(`{"Version":"2012-10-17","Statement":[{"Effect":"Deny","Principal":{"AWS":["*"]},"Action":["s3:GetObject","s3:PutObject"],"Resource":["arn:aws:s3:::%s/*"]}]}`, cfg.MinioBucket)
	if err := minioClient.SetBucketPolicy(context.Background(), cfg.MinioBucket, denyAllPolicy); err != nil {
		log.Printf("warning: could not set deny-all bucket policy: %v", err)
	}
	log.Println("Connected to MinIO")

	// Repos & services
	profileRepo := repository.NewProfileRepository(db)
	blockRepo := repository.NewBlockRepository(db)
	avatarSvc := service.NewAvatarService(minioClient, cfg.MinioBucket, cfg.MinioEndpoint)

	// Handlers
	profileHandler := handler.NewProfileHandler(profileRepo, blockRepo, avatarSvc, rdb, cfg)
	blockHandler := handler.NewBlockHandler(blockRepo, avatarSvc)

	// Fiber
	app := fiber.New(fiber.Config{
		AppName:      "profile-svc",
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		BodyLimit:    10 * 1024 * 1024, // 10MB for avatar upload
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
		Format: "[profile-svc] ${time} | ${status} | ${latency} | ${method} ${path}\n",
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
		AllowMethods: "GET, POST, PUT, DELETE, OPTIONS",
	}))

	// PHASE-19-sec: resolve CF-Connecting-IP + global rate limit.
	app.Use(middleware.RealIP())
	app.Use(middleware.RateLimit(rdb, 20, time.Second))

	jwtMiddleware := middleware.NewJWTMiddleware(cfg.JWTPublicKeyPath)

	// Routes
	// PHASE-19-sec3+db: trimmed + DB ping cho k8s readiness.
	// 3s ping budget absorbs a TLS reconnect to Vultr after the idle pool
	// reap (SetConnMaxIdleTime=2m). 1s was too tight: handshake to the
	// cloud DB occasionally exceeded the budget during quiet hours and
	// flapped the docker healthcheck.
	app.Get("/health", func(c *fiber.Ctx) error {
		pctx, cancel := context.WithTimeout(c.UserContext(), 3*time.Second)
		defer cancel()
		if err := db.PingContext(pctx); err != nil {
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"status": "degraded"})
		}
		return c.JSON(fiber.Map{"status": "ok"})
	})

	api := app.Group("/api/v1", jwtMiddleware.Authenticate)
	api.Get("/profile/me", profileHandler.GetMyProfile)
	api.Put("/profile/me", profileHandler.UpdateProfile)
	api.Put("/profile/interests", profileHandler.SetInterests)
	api.Put("/profile/preferences", profileHandler.SetPreferences)
	// PHASE-19-sec: avatar upload is the main bandwidth abuse vector → strict cap.
	api.Post("/profile/avatar",
		middleware.RateLimit(rdb, 3, 10*time.Second), profileHandler.UploadAvatar)
	api.Put("/profile/vacation-mode", profileHandler.ToggleVacationMode)
	api.Get("/profile/interests", profileHandler.GetAllInterests)
	// Block API (PHASE-21 trust/safety). Registered BEFORE the /profile/:userID
	// wildcard, otherwise Fiber matches "/profile/blocks" against the param
	// route and tries to resolve a user with id="blocks".
	api.Get("/profile/blocks", blockHandler.List)
	api.Post("/profile/blocks", blockHandler.Create)
	api.Delete("/profile/blocks", blockHandler.Delete)
	api.Get("/profile/:userID", profileHandler.GetPublicProfile)

	// Graceful shutdown
	go func() {
		port := fmt.Sprintf(":%s", cfg.AppPort)
		log.Printf("profile-svc listening on %s", port)
		if err := app.Listen(port); err != nil {
			log.Fatalf("failed to start server: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down profile-svc...")
	_ = app.ShutdownWithTimeout(10 * time.Second)
}
