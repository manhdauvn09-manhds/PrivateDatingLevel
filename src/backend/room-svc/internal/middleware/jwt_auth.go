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

// CookieName is the httpOnly session cookie name set by the Next.js BFF
// (see WEB_FRONTEND_DESIGN.md §6).
const CookieName = "pld_session"

func (m *JWTMiddleware) Authenticate(c *fiber.Ctx) error {
	tokenStr := extractToken(c)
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

// WSUpgradeMiddleware upgrades HTTP to WebSocket if JWT is valid.
// Accepts the token from (in order): Authorization header, ?token= query, pld_session cookie.
func (m *JWTMiddleware) WSUpgradeMiddleware(c *fiber.Ctx) error {
	if !fws.IsWebSocketUpgrade(c) {
		return fiber.ErrUpgradeRequired
	}
	tokenStr := extractToken(c)
	userID, err := m.parseToken(tokenStr)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "invalid_token"})
	}
	c.Locals("user_id", userID)
	return c.Next()
}

// extractToken inspects the request for a JWT in (priority order):
//  1. Authorization: Bearer <token> header
//  2. pld_session httpOnly cookie set by the Next.js BFF (PHASE-03)
//
// PHASE-19-sec3: ?token= query was removed — tokens in URL get logged by every
// upstream proxy (Nginx access log, CDN edge log) which is a long-lived leak.
// WebSocket clients must use cookie or Sec-WebSocket-Protocol header instead.
func extractToken(c *fiber.Ctx) string {
	if h := c.Get("Authorization"); h != "" {
		parts := strings.SplitN(h, " ", 2)
		if len(parts) == 2 && parts[0] == "Bearer" && parts[1] != "" {
			return parts[1]
		}
	}
	if ck := c.Cookies(CookieName); ck != "" {
		return ck
	}
	return ""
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
