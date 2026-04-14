package config

import (
	"os"
)

// Config holds all configuration for the admin service.
type Config struct {
	AppPort         string
	DBDSNDating     string
	JWTPublicKeyPath string
	AllowedOrigins  string
}

// Load reads configuration from environment variables.
func Load() *Config {
	return &Config{
		AppPort:          getEnv("APP_PORT_ADMIN", "8006"),
		DBDSNDating:      getEnv("DB_DSN_DATING", ""),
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
