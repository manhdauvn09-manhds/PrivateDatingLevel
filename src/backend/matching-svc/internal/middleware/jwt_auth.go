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
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "missing_token"})
	}
	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) != 2 || parts[0] != "Bearer" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "invalid_token_format"})
	}
	token, err := jwt.Parse(parts[1], func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodRSA); !ok {
			return nil, fiber.ErrUnauthorized
		}
		if m.publicKey == nil {
			return nil, fiber.ErrUnauthorized
		}
		return m.publicKey, nil
	})
	if err != nil || !token.Valid {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "invalid_token"})
	}
	claims, _ := token.Claims.(jwt.MapClaims)
	c.Locals("user_id", claims["user_id"].(string))
	return c.Next()
}
