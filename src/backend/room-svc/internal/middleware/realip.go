// PHASE-19-sec: real-IP middleware.
// Reads CF-Connecting-IP (Cloudflare) → falls back to first X-Forwarded-For hop → RemoteAddr.
// Stores resolved IP in c.Locals("real_ip") for downstream handlers (audit, rate limit).
//
// NOTE: only trust CF-Connecting-IP if upstream is verified Cloudflare. Nginx must
// `set_real_ip_from <CF CIDR>` and only set the header from trusted hops; otherwise
// any client can spoof. Document required nginx config in deployment.
package middleware

import (
	"net"
	"strings"

	"github.com/gofiber/fiber/v2"
)

const realIPLocal = "real_ip"

// RealIP returns a Fiber middleware that resolves the client IP from CF headers.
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
		// First entry is the client; rest are proxies.
		if idx := strings.IndexByte(v, ','); idx >= 0 {
			v = strings.TrimSpace(v[:idx])
		}
		if net.ParseIP(v) != nil {
			return v
		}
	}
	return c.IP()
}

// RealIP returns the resolved client IP from the context (or c.IP() fallback).
func ResolveIP(c *fiber.Ctx) string {
	if v, ok := c.Locals(realIPLocal).(string); ok && v != "" {
		return v
	}
	return c.IP()
}
