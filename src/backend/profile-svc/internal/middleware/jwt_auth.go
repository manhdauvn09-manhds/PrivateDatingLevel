package middleware

import (
	"crypto/rsa"
	"os"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
)

type JWTMiddleware struct {
	publicKey *rsa.PublicKey
}

func NewJWTMiddleware(publicKeyPath string) *JWTMiddleware {
	data, err := os.ReadFile(publicKeyPath)
	if err != nil {
		// In development, allow startup without key (will fail at request time)
		return &JWTMiddleware{}
	}
	key, err := jwt.ParseRSAPublicKeyFromPEM(data)
	if err != nil {
		return &JWTMiddleware{}
	}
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
