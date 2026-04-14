package middleware

import (
	"crypto/rsa"
	"os"
	"strings"

	"github.com/gofiber/fiber/v2"
	fws "github.com/gofiber/websocket/v2"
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
	// Also support token in query param for WebSocket
	tokenStr := ""
	if authHeader != "" {
		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) == 2 && parts[0] == "Bearer" {
			tokenStr = parts[1]
		}
	}
	if tokenStr == "" {
		tokenStr = c.Query("token")
	}
	if tokenStr == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "missing_token", "message": "Authorization required",
		})
	}

	userID, err := m.parseToken(tokenStr)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "invalid_token", "message": "Token invalid or expired",
		})
	}
	c.Locals("user_id", userID)
	return c.Next()
}

// WSUpgradeMiddleware upgrades HTTP to WebSocket if JWT is valid
func (m *JWTMiddleware) WSUpgradeMiddleware(c *fiber.Ctx) error {
	if !fws.IsWebSocketUpgrade(c) {
		return fiber.ErrUpgradeRequired
	}
	tokenStr := c.Query("token")
	if tokenStr == "" {
		authHeader := c.Get("Authorization")
		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) == 2 {
			tokenStr = parts[1]
		}
	}
	userID, err := m.parseToken(tokenStr)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "invalid_token"})
	}
	c.Locals("user_id", userID)
	return c.Next()
}

func (m *JWTMiddleware) parseToken(tokenStr string) (string, error) {
	token, err := jwt.Parse(tokenStr, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodRSA); !ok {
			return nil, fiber.ErrUnauthorized
		}
		if m.publicKey == nil {
			return nil, fiber.ErrUnauthorized
		}
		return m.publicKey, nil
	})
	if err != nil || !token.Valid {
		return "", fiber.ErrUnauthorized
	}
	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return "", fiber.ErrUnauthorized
	}
	userID, _ := claims["user_id"].(string)
	return userID, nil
}
