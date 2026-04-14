package middleware

import (
	"crypto/rsa"
	"database/sql"
	"os"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
)

// JWTMiddleware validates RS256 Bearer tokens and populates Fiber Locals.
type JWTMiddleware struct {
	publicKey *rsa.PublicKey
	db        *sql.DB
}

// NewJWTMiddleware loads the RSA public key and returns a JWTMiddleware.
// db is used by RequireAdmin to verify admin status from the database.
func NewJWTMiddleware(publicKeyPath string, db *sql.DB) *JWTMiddleware {
	data, err := os.ReadFile(publicKeyPath)
	if err != nil {
		return &JWTMiddleware{db: db}
	}
	key, err := jwt.ParseRSAPublicKeyFromPEM(data)
	if err != nil {
		return &JWTMiddleware{db: db}
	}
	return &JWTMiddleware{publicKey: key, db: db}
}

// Authenticate validates the JWT and sets user_id + user_status in Locals.
func (m *JWTMiddleware) Authenticate(c *fiber.Ctx) error {
	authHeader := c.Get("Authorization")
	if authHeader == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "missing_token",
			"message": "Authorization header is required",
		})
	}

	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) != 2 || parts[0] != "Bearer" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "invalid_token_format",
			"message": "Authorization must be Bearer token",
		})
	}

	tokenString := parts[1]
	token, err := jwt.Parse(tokenString, func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodRSA); !ok {
			return nil, fiber.ErrUnauthorized
		}
		if m.publicKey == nil {
			return nil, fiber.ErrUnauthorized
		}
		return m.publicKey, nil
	})

	if err != nil || !token.Valid {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "invalid_token",
			"message": "Token is invalid or expired",
		})
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "invalid_claims",
			"message": "Could not parse token claims",
		})
	}

	userID, _ := claims["user_id"].(string)
	if userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "missing_user_id",
			"message": "Token does not contain user_id",
		})
	}

	c.Locals("user_id", userID)
	c.Locals("user_status", claims["status"])
	return c.Next()
}

// RequireAdmin checks that the authenticated user has is_admin = 1 in the
// users table. Must be used after Authenticate.
func (m *JWTMiddleware) RequireAdmin(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(string)
	if !ok || userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "unauthorized",
		})
	}

	var isAdmin bool
	err := m.db.QueryRowContext(c.UserContext(),
		`SELECT is_admin FROM users WHERE user_id = ? AND status != 'deactivated'`, userID).
		Scan(&isAdmin)
	if err != nil || !isAdmin {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "forbidden",
		})
	}
	return c.Next()
}
