package config

import (
	"fmt"
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

// Config holds all configuration for the identity service.
type Config struct {
	AppEnv string
	Port   int

	// Database
	DBHost     string
	DBPort     int
	DBUser     string
	DBPassword string
	DBName     string
	// DBTLSMode mirrors go-sql-driver/mysql's `tls` DSN option.
	// Empty = no TLS. Common values: "true", "skip-verify", "preferred".
	// Vultr Managed MySQL serves a cert signed by an internal CA that is not in
	// alpine's default trust store, so production uses "skip-verify" (still
	// encrypted in transit, just no peer cert validation).
	DBTLSMode string

	// Redis
	RedisAddr     string
	RedisPassword string
	RedisDB       int

	// JWT
	JWTPublicKeyPath string

	// CORS
	AllowedOrigins string
}

// Load reads configuration from environment variables.
// It attempts to load a .env file first; missing file is not fatal.
func Load() (*Config, error) {
	// Best-effort load of .env; ignore error if file absent.
	_ = godotenv.Load()

	cfg := &Config{
		AppEnv: getEnv("APP_ENV", "development"),

		DBHost:     getEnv("DB_HOST", "localhost"),
		DBUser:     getEnv("DB_USER", "root"),
		DBPassword: getEnv("DB_PASSWORD", ""),
		DBName:     getEnv("DB_NAME", "identity_zone"),
		DBTLSMode:  getEnv("DB_TLS_MODE", ""),

		RedisAddr:     getEnv("REDIS_ADDR", "localhost:6379"),
		RedisPassword: getEnv("REDIS_PASSWORD", ""),

		JWTPublicKeyPath: getEnv("JWT_PUBLIC_KEY_PATH", "/secrets/jwt_public.pem"),
		AllowedOrigins:   getEnv("CORS_ALLOWED_ORIGINS", ""),
	}

	var err error

	cfg.Port, err = strconv.Atoi(getEnv("PORT", "8002"))
	if err != nil {
		return nil, fmt.Errorf("invalid PORT: %w", err)
	}

	cfg.DBPort, err = strconv.Atoi(getEnv("DB_PORT", "3306"))
	if err != nil {
		return nil, fmt.Errorf("invalid DB_PORT: %w", err)
	}

	cfg.RedisDB, err = strconv.Atoi(getEnv("REDIS_DB", "0"))
	if err != nil {
		return nil, fmt.Errorf("invalid REDIS_DB: %w", err)
	}

	return cfg, nil
}

// DSN returns the MySQL data source name.
func (c *Config) DSN() string {
	dsn := fmt.Sprintf(
		"%s:%s@tcp(%s:%d)/%s?parseTime=true&charset=utf8mb4&collation=utf8mb4_unicode_ci",
		c.DBUser, c.DBPassword, c.DBHost, c.DBPort, c.DBName,
	)
	if c.DBTLSMode != "" {
		dsn += "&tls=" + c.DBTLSMode
	}
	return dsn
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
