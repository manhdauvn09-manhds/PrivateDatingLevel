package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/go-sql-driver/mysql"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/auth-svc/internal/config"
	"github.com/privatedating/auth-svc/internal/handler"
	"github.com/privatedating/auth-svc/internal/middleware"
	"github.com/privatedating/auth-svc/internal/repository"
	"github.com/privatedating/auth-svc/internal/service"
)

func main() {
	// ------------------------------------------------------------------ //
	// Configuration
	// ------------------------------------------------------------------ //
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}

	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	// ------------------------------------------------------------------ //
	// MySQL connections
	// ------------------------------------------------------------------ //
	identityDB, err := openMySQL(cfg.DBDSNIdentity)
	if err != nil {
		log.Fatalf("mysql identity_zone: %v", err)
	}
	defer identityDB.Close()

	datingDB, err := openMySQL(cfg.DBDSNDating)
	if err != nil {
		log.Fatalf("mysql dating_zone: %v", err)
	}
	defer datingDB.Close()

	// ------------------------------------------------------------------ //
	// Redis connection
	// ------------------------------------------------------------------ //
	rdb, err := openRedis(cfg)
	if err != nil {
		log.Fatalf("redis: %v", err)
	}
	defer rdb.Close()

	// ------------------------------------------------------------------ //
	// Services & Repositories
	// ------------------------------------------------------------------ //
	identityRepo := repository.NewIdentityRepository(identityDB)
	userRepo := repository.NewUserRepository(datingDB)
	auditRepo := repository.NewAuditRepository(identityDB) // Issue #14: Create audit repository

	oidcSvc := service.NewOIDCService(cfg)

	jwtSvc, err := service.NewJWTService(cfg, rdb)
	if err != nil {
		log.Fatalf("jwt service: %v", err)
	}

	authHandler := handler.NewAuthHandler(cfg, oidcSvc, jwtSvc, identityRepo, userRepo, auditRepo)

	// ------------------------------------------------------------------ //
	// Router
	// ------------------------------------------------------------------ //
	router := buildRouter(cfg, rdb, jwtSvc, authHandler)

	// ------------------------------------------------------------------ //
	// HTTP server with graceful shutdown
	// ------------------------------------------------------------------ //
	addr := fmt.Sprintf(":%s", cfg.AppPort)
	srv := &http.Server{
		Addr:         addr,
		Handler:      router,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	// Start in a goroutine so we can listen for OS signals.
	go func() {
		log.Printf("auth-svc listening on %s (env=%s)", addr, cfg.AppEnv)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("listen: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("shutting down auth-svc…")

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Fatalf("server forced to shutdown: %v", err)
	}
	log.Println("auth-svc stopped")
}

// buildRouter wires up all middleware and routes.
func buildRouter(
	cfg *config.Config,
	rdb *redis.Client,
	jwtSvc *service.JWTService,
	authHandler *handler.AuthHandler,
) *gin.Engine {
	router := gin.New()
	router.Use(gin.Recovery())
	router.Use(gin.Logger())

	// Health check – no rate limit, no auth.
	router.GET("/health", authHandler.Health)

	// API v1 group with rate limiting applied globally.
	v1 := router.Group("/api/v1")
	v1.Use(middleware.RateLimit(rdb))

	// Public auth routes.
	auth := v1.Group("/auth")
	{
		auth.POST("/callback", authHandler.Callback)
		// Alias used by the Next.js BFF (PHASE-03).
		auth.POST("/oidc/exchange", authHandler.Callback)
		auth.POST("/refresh", authHandler.Refresh)
		auth.POST("/logout", authHandler.Logout)
		// Dev-only login (returns 404 unless ENABLE_DEV_LOGIN=true and APP_ENV != production).
		auth.POST("/dev-login", authHandler.DevLogin)

		// Protected route – requires a valid JWT.
		protected := auth.Group("")
		protected.Use(middleware.RequireAuth(jwtSvc))
		{
			protected.GET("/me", authHandler.Me)
		}
	}

	return router
}

// openMySQL opens and validates a MySQL connection.
func openMySQL(dsn string) (*sql.DB, error) {
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, fmt.Errorf("open: %w", err)
	}

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)
	db.SetConnMaxIdleTime(2 * time.Minute) // PHASE-19-db: reap idle conn sau 2m

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("ping: %w", err)
	}
	return db, nil
}

// openRedis opens and validates a Redis connection.
func openRedis(cfg *config.Config) (*redis.Client, error) {
	opt, err := redis.ParseURL(cfg.RedisURL)
	if err != nil {
		return nil, fmt.Errorf("parse url: %w", err)
	}
	if cfg.RedisPassword != "" {
		opt.Password = cfg.RedisPassword
	}

	rdb := redis.NewClient(opt)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := rdb.Ping(ctx).Err(); err != nil {
		rdb.Close()
		return nil, fmt.Errorf("ping: %w", err)
	}
	return rdb, nil
}
