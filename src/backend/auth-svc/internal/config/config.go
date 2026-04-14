package config

import (
	"fmt"
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

// Config holds all configuration loaded from environment variables.
type Config struct {
	// Database
	DBDSNIdentity string
	DBDSNDating   string

	// Redis
	RedisURL      string
	RedisPassword string

	// JWT
	JWTPrivateKeyPath    string
	JWTPublicKeyPath     string
	JWTExpiryMinutes     int
	JWTRefreshExpiryDays int

	// OIDC / SSO
	OIDCIssuer       string
	OIDCClientID     string
	OIDCClientSecret string
	OIDCRedirectURI  string

	// Security
	ServerPepper string
	AESKey       string

	// App
	AppPort string
	AppEnv  string
}

// Load reads configuration from a .env file (if present) and then from the
// process environment. Environment variables always win over the .env file.
func Load() (*Config, error) {
	// Attempt to load .env – ignore the error so the service still boots
	// when the file is absent (e.g. in production containers).
	_ = godotenv.Load()

	cfg := &Config{}

	// Database
	cfg.DBDSNIdentity = requireEnv("DB_DSN_IDENTITY")
	cfg.DBDSNDating = requireEnv("DB_DSN_DATING")

	// Redis
	cfg.RedisURL = requireEnv("REDIS_URL")
	cfg.RedisPassword = os.Getenv("REDIS_PASSWORD") // optional

	// JWT
	cfg.JWTPrivateKeyPath = requireEnv("JWT_PRIVATE_KEY_PATH")
	cfg.JWTPublicKeyPath = requireEnv("JWT_PUBLIC_KEY_PATH")

	var err error
	cfg.JWTExpiryMinutes, err = envInt("JWT_EXPIRY_MINUTES", 60)
	if err != nil {
		return nil, err
	}
	cfg.JWTRefreshExpiryDays, err = envInt("JWT_REFRESH_EXPIRY_DAYS", 30)
	if err != nil {
		return nil, err
	}

	// OIDC
	cfg.OIDCIssuer = requireEnv("OIDC_ISSUER")
	cfg.OIDCClientID = requireEnv("OIDC_CLIENT_ID")
	cfg.OIDCClientSecret = requireEnv("OIDC_CLIENT_SECRET")
	cfg.OIDCRedirectURI = requireEnv("OIDC_REDIRECT_URI")

	// Security
	cfg.ServerPepper = requireEnv("SERVER_PEPPER")
	cfg.AESKey = requireEnv("AES_KEY")

	// App
	cfg.AppPort = envOrDefault("APP_PORT", "8001")
	cfg.AppEnv = envOrDefault("APP_ENV", "production")

	return cfg, nil
}

// requireEnv returns the value of the named environment variable. It panics
// with a descriptive message when the variable is unset or empty, so that
// mis-configured deployments fail fast on startup.
func requireEnv(key string) string {
	v := os.Getenv(key)
	if v == "" {
		panic(fmt.Sprintf("required environment variable %q is not set", key))
	}
	return v
}

func envOrDefault(key, defaultVal string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return defaultVal
}

func envInt(key string, defaultVal int) (int, error) {
	v := os.Getenv(key)
	if v == "" {
		return defaultVal, nil
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return 0, fmt.Errorf("environment variable %q must be an integer: %w", key, err)
	}
	return n, nil
}
