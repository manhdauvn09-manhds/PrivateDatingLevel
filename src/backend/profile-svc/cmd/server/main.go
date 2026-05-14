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
	// Ensure bucket exists
	bucketExists, err := minioClient.BucketExists(context.Background(), cfg.MinioBucket)
	if err != nil || !bucketExists {
		if mkErr := minioClient.MakeBucket(context.Background(), cfg.MinioBucket, minio.MakeBucketOptions{}); mkErr != nil {
			log.Printf("warning: could not create MinIO bucket: %v", mkErr)
		} else {
			log.Printf("Created MinIO bucket: %s", cfg.MinioBucket)
		}
	}
	log.Println("Connected to MinIO")

	// Repos & services
	profileRepo := repository.NewProfileRepository(db)
	avatarSvc := service.NewAvatarService(minioClient, cfg.MinioBucket, cfg.MinioEndpoint)

	// Handlers
	profileHandler := handler.NewProfileHandler(profileRepo, avatarSvc, rdb, cfg)

	// Fiber
	app := fiber.New(fiber.Config{
		AppName:      "profile-svc",
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
		BodyLimit:    10 * 1024 * 1024, // 10MB for avatar upload
	})
	app.Use(recover.New())
	app.Use(logger.New())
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
	// PHASE-19-sec3: trimmed health.
	app.Get("/health", func(c *fiber.Ctx) error {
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
