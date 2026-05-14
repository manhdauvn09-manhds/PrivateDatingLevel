// PHASE-19-sec: real-IP middleware. See room-svc/internal/middleware/realip.go for rationale.
package middleware

import (
	"net"
	"strings"

	"github.com/gofiber/fiber/v2"
)

const realIPLocal = "real_ip"

func RealIP() fiber.Handler {
	return func(c *fiber.Ctx) error {
		ip := pickIP(c)
		c.Locals(realIPLocal, ip)
		return c.Next()
	}
}

func pickIP(c *fiber.Ctx) string {
	if v := strings.TrimSpace(c.Get("CF-Connecting-IP")); v != "" {
		if net.ParseIP(v) != nil {
			return v
		}
	}
	if v := strings.TrimSpace(c.Get("X-Forwarded-For")); v != "" {
		if idx := strings.IndexByte(v, ','); idx >= 0 {
			v = strings.TrimSpace(v[:idx])
		}
		if net.ParseIP(v) != nil {
			return v
		}
	}
	return c.IP()
}

func ResolveIP(c *fiber.Ctx) string {
	if v, ok := c.Locals(realIPLocal).(string); ok && v != "" {
		return v
	}
	return c.IP()
}
