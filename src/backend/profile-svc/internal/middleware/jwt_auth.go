package middleware

import (
	"crypto/rsa"
	"fmt"
	"os"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
)

type JWTMiddleware struct {
	publicKey *rsa.PublicKey
}

func NewJWTMiddleware(publicKeyPath string) *JWTMiddleware {
	if publicKeyPath == "" {
		// PHASE-21: public key path must be configured
		return &JWTMiddleware{}
	}

	data, err := os.ReadFile(publicKeyPath)
	if err != nil {
		// Log but don't fail — will return 401 on request with helpful logging
		fmt.Fprintf(os.Stderr, "WARNING: JWT public key not found at %s: %v\n", publicKeyPath, err)
		fmt.Fprintf(os.Stderr, "All authenticated endpoints will return 401 until key is available\n")
		return &JWTMiddleware{}
	}

	key, err := jwt.ParseRSAPublicKeyFromPEM(data)
	if err != nil {
		fmt.Fprintf(os.Stderr, "WARNING: Failed to parse JWT public key at %s: %v\n", publicKeyPath, err)
		fmt.Fprintf(os.Stderr, "Make sure the key is a valid RSA public key in PEM format\n")
		return &JWTMiddleware{}
	}

	fmt.Fprintf(os.Stderr, "✓ JWT public key loaded successfully from %s\n", publicKeyPath)
	return &JWTMiddleware{publicKey: key}
}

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
	token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodRSA); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		if m.publicKey == nil {
			return nil, fmt.Errorf("public key not loaded")
		}
		return m.publicKey, nil
	})

	if err != nil {
		// PHASE-21: log the specific error for debugging
		fmt.Fprintf(os.Stderr, "JWT parse error: %v\n", err)
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "invalid_token",
			"message": fmt.Sprintf("Token parsing failed: %v", err),
		})
	}

	if !token.Valid {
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
