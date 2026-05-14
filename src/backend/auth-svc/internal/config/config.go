package config

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"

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
	OIDCIssuer        string
	OIDCClientID      string
	OIDCClientSecret  string
	OIDCRedirectURI   string   // primary (back-compat)
	OIDCRedirectURIs  []string // allowlist (PHASE-03)

	// Security
	ServerPepper string
	AESKey       string

	// App
	AppPort string
	AppEnv  string

	// Dev login (PHASE-03 — only honoured when AppEnv != production)
	DevLoginEnabled bool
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

	// Optional comma-separated allowlist; defaults to the single primary URI.
	if raw := strings.TrimSpace(os.Getenv("OIDC_REDIRECT_URIS")); raw != "" {
		for _, u := range strings.Split(raw, ",") {
			if s := strings.TrimSpace(u); s != "" {
				cfg.OIDCRedirectURIs = append(cfg.OIDCRedirectURIs, s)
			}
		}
	} else {
		cfg.OIDCRedirectURIs = []string{cfg.OIDCRedirectURI}
	}

	// Security
	cfg.ServerPepper = requireEnv("SERVER_PEPPER")
	// PHASE-19-sec7: minimum 32-byte (256-bit) pepper for HMAC-SHA256.
	// Short peppers can be brute-forced offline given a known fingerprint+email.
	if len(cfg.ServerPepper) < 32 {
		log.Fatalf("SERVER_PEPPER must be ≥ 32 bytes; got %d", len(cfg.ServerPepper))
	}
	cfg.AESKey = requireEnv("AES_KEY")
	// AES-256 needs 32 bytes; reject shorter keys.
	if len(cfg.AESKey) < 32 {
		log.Fatalf("AES_KEY must be ≥ 32 bytes; got %d", len(cfg.AESKey))
	}

	// App
	cfg.AppPort = envOrDefault("APP_PORT", "8001")
	cfg.AppEnv = envOrDefault("APP_ENV", "production")

	// Dev login flag — fail-closed in production regardless of env value.
	cfg.DevLoginEnabled = envOrDefault("ENABLE_DEV_LOGIN", "false") == "true" && cfg.AppEnv != "production"

	return cfg, nil
}

// IsAllowedRedirectURI returns true when the supplied URI matches the
// configured allowlist. Comparison is exact (no wildcard) per OIDC spec.
func (c *Config) IsAllowedRedirectURI(uri string) bool {
	if uri == "" {
		return false
	}
	for _, a := range c.OIDCRedirectURIs {
		if a == uri {
			return true
		}
	}
	return false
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
