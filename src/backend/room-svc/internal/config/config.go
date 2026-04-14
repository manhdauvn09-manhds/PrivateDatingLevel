package config

import "os"

// Config holds all runtime configuration for room-svc.
type Config struct {
	DBDSNDating      string
	RedisURL         string
	JWTPublicKeyPath string
	AppPort          string
	AppEnv           string
	AllowedOrigins   string
}

// Load reads environment variables into Config.
func Load() *Config {
	return &Config{
		DBDSNDating:      getEnv("DB_DSN_DATING", ""),
		RedisURL:         getEnv("REDIS_URL", "redis://localhost:6379/0"),
		JWTPublicKeyPath: getEnv("JWT_PUBLIC_KEY_PATH", "/secrets/jwt_public.pem"),
		AppPort:          getEnv("APP_PORT_ROOM", "8005"),
		AppEnv:           getEnv("APP_ENV", "development"),
		AllowedOrigins:   getEnv("CORS_ALLOWED_ORIGINS", ""),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
