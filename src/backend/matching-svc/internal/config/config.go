package config

import "os"

// Config holds all runtime configuration for matching-svc.
type Config struct {
	AppPort          string
	AppEnv           string
	DBDSNDating      string
	RedisURL         string
	JWTPublicKeyPath string
	AllowedOrigins   string
}

// Load reads environment variables into Config.
func Load() *Config {
	return &Config{
		AppPort:          getEnv("APP_PORT_MATCHING", "8004"),
		AppEnv:           getEnv("APP_ENV", "development"),
		DBDSNDating:      getEnv("DB_DSN_DATING", ""),
		RedisURL:         getEnv("REDIS_URL", "redis://localhost:6379/0"),
		JWTPublicKeyPath: getEnv("JWT_PUBLIC_KEY_PATH", "/secrets/jwt_public.pem"),
		AllowedOrigins:   getEnv("CORS_ALLOWED_ORIGINS", ""),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
