package config

import "os"

// Config holds all runtime configuration for profile-svc.
type Config struct {
	AppPort          string
	AppEnv           string
	DBDSNDating      string
	RedisURL         string
	JWTPublicKeyPath string
	MinioEndpoint    string
	MinioAccessKey   string
	MinioSecretKey   string
	MinioSecure      bool
	MinioBucket      string
	AllowedOrigins   string
}

// Load reads environment variables (and an optional .env file) into Config.
func Load() *Config {
	return &Config{
		AppPort:          getEnv("APP_PORT_PROFILE", "8003"),
		AppEnv:           getEnv("APP_ENV", "development"),
		DBDSNDating:      getEnv("DB_DSN_DATING", ""),
		RedisURL:         getEnv("REDIS_URL", "redis://localhost:6379/0"),
		JWTPublicKeyPath: getEnv("JWT_PUBLIC_KEY_PATH", "/secrets/jwt_public.pem"),
		MinioEndpoint:    getEnv("MINIO_ENDPOINT", "localhost:9000"),
		MinioAccessKey:   getEnv("MINIO_ACCESS_KEY", "minioadmin"),
		MinioSecretKey:   getEnv("MINIO_SECRET_KEY", "minioadmin"),
		MinioSecure:      getEnvBool("MINIO_USE_SSL", false),
		MinioBucket:      getEnv("MINIO_BUCKET_AVATARS", "avatars"),
		AllowedOrigins:   getEnv("CORS_ALLOWED_ORIGINS", ""),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvBool(key string, fallback bool) bool {
	v := os.Getenv(key)
	if v == "true" || v == "1" {
		return true
	}
	if v == "false" || v == "0" {
		return false
	}
	return fallback
}
