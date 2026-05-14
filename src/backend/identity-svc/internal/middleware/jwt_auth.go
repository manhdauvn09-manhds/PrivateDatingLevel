package middleware

import (
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
)

// Claims represents the JWT payload fields used across services.
type Claims struct {
	Subject   string
	UserID    string
	Email     string
	Role      string
	ExpiresAt time.Time
}

var (
	ErrMissingToken = errors.New("missing authorization token")
	ErrInvalidToken = errors.New("invalid token")
	ErrExpiredToken = errors.New("token has expired")
)

// jwtMiddleware is a Fiber middleware that validates RS256-signed JWTs.
type jwtMiddleware struct {
	publicKey *rsa.PublicKey
}

// NewJWTAuth loads the RSA public key from the given PEM file path and
// returns a Fiber handler that enforces JWT authentication.
func NewJWTAuth(publicKeyPath string) (fiber.Handler, error) {
	key, err := loadRSAPublicKey(publicKeyPath)
	if err != nil {
		return nil, fmt.Errorf("jwt middleware: %w", err)
	}

	m := &jwtMiddleware{publicKey: key}
	return m.handle, nil
}

func (m *jwtMiddleware) handle(c *fiber.Ctx) error {
	// PHASE-19-sec round 2: do not echo internal error strings to the client —
	// always return the same generic "unauthorized" so attackers can't
	// distinguish missing-token / bad-signature / expired etc.
	if _, err := extractBearerToken(c); err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	token, _ := extractBearerToken(c)

	claims, err := m.validateToken(token)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	c.Locals("claims", claims)
	c.Locals("userID", claims.UserID)
	return c.Next()
}

// validateToken parses and verifies a compact JWT string.
// Only RS256 is accepted. Expiry and basic claim presence are checked.
func (m *jwtMiddleware) validateToken(tokenStr string) (*Claims, error) {
	parts := strings.Split(tokenStr, ".")
	if len(parts) != 3 {
		return nil, ErrInvalidToken
	}

	// Verify RS256 signature over "header.payload".
	headerPayload := parts[0] + "." + parts[1]
	sigBytes, err := base64URLDecode(parts[2])
	if err != nil {
		return nil, ErrInvalidToken
	}

	digest := sha256.Sum256([]byte(headerPayload))
	if err = rsa.VerifyPKCS1v15(m.publicKey, crypto.SHA256, digest[:], sigBytes); err != nil {
		return nil, ErrInvalidToken
	}

	// Confirm algorithm in header.
	headerBytes, err := base64URLDecode(parts[0])
	if err != nil {
		return nil, ErrInvalidToken
	}

	var header map[string]interface{}
	if err = json.Unmarshal(headerBytes, &header); err != nil {
		return nil, ErrInvalidToken
	}

	alg, _ := header["alg"].(string)
	if alg != "RS256" {
		return nil, ErrInvalidToken
	}

	// Decode payload.
	payloadBytes, err := base64URLDecode(parts[1])
	if err != nil {
		return nil, ErrInvalidToken
	}

	var payload map[string]interface{}
	if err = json.Unmarshal(payloadBytes, &payload); err != nil {
		return nil, ErrInvalidToken
	}

	// Validate expiry.
	expVal, ok := payload["exp"].(float64)
	if !ok {
		return nil, ErrInvalidToken
	}
	expiresAt := time.Unix(int64(expVal), 0)
	if time.Now().After(expiresAt) {
		return nil, ErrExpiredToken
	}

	sub, _ := payload["sub"].(string)
	userID, _ := payload["user_id"].(string)
	if userID == "" {
		userID = sub
	}
	email, _ := payload["email"].(string)
	role, _ := payload["role"].(string)

	return &Claims{
		Subject:   sub,
		UserID:    userID,
		Email:     email,
		Role:      role,
		ExpiresAt: expiresAt,
	}, nil
}

// GetClaims retrieves the parsed claims stored by this middleware.
func GetClaims(c *fiber.Ctx) *Claims {
	claims, _ := c.Locals("claims").(*Claims)
	return claims
}

// GetUserID retrieves the authenticated user's ID from locals.
func GetUserID(c *fiber.Ctx) string {
	id, _ := c.Locals("userID").(string)
	return id
}

// ---------- helpers ----------

func extractBearerToken(c *fiber.Ctx) (string, error) {
	auth := c.Get("Authorization")
	if auth == "" {
		return "", ErrMissingToken
	}
	parts := strings.SplitN(auth, " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return "", ErrInvalidToken
	}
	token := strings.TrimSpace(parts[1])
	if token == "" {
		return "", ErrMissingToken
	}
	return token, nil
}

func loadRSAPublicKey(path string) (*rsa.PublicKey, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read public key file %q: %w", path, err)
	}

	block, _ := pem.Decode(data)
	if block == nil {
		return nil, errors.New("failed to decode PEM block from public key file")
	}

	switch block.Type {
	case "PUBLIC KEY":
		pub, err := x509.ParsePKIXPublicKey(block.Bytes)
		if err != nil {
			return nil, fmt.Errorf("parse PKIX public key: %w", err)
		}
		rsaKey, ok := pub.(*rsa.PublicKey)
		if !ok {
			return nil, errors.New("key is not an RSA public key")
		}
		return rsaKey, nil

	case "RSA PUBLIC KEY":
		rsaKey, err := x509.ParsePKCS1PublicKey(block.Bytes)
		if err != nil {
			return nil, fmt.Errorf("parse PKCS1 public key: %w", err)
		}
		return rsaKey, nil

	default:
		return nil, fmt.Errorf("unsupported PEM block type: %s", block.Type)
	}
}

// base64URLDecode decodes a base64url-encoded string (no padding required).
func base64URLDecode(s string) ([]byte, error) {
	// Pad to a multiple of 4.
	switch len(s) % 4 {
	case 2:
		s += "=="
	case 3:
		s += "="
	}
	return base64.URLEncoding.DecodeString(s)
}
