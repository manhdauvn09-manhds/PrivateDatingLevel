// PHASE-19-sec3: real-IP middleware with trusted-proxy validation.
package middleware

import (
	"fmt"
	"net"
	"os"
	"strings"
	"sync"

	"github.com/gofiber/fiber/v2"
)

const realIPLocal = "real_ip"

var (
	trustedOnce sync.Once
	trustedNets []*net.IPNet
)

func trustedProxyNets() []*net.IPNet {
	trustedOnce.Do(func() {
		raw := os.Getenv("TRUSTED_PROXY_CIDRS")
		if raw == "" {
			raw = "127.0.0.0/8"
			// PHASE-19-sec6: warn in prod if unset.
			if os.Getenv("APP_ENV") == "production" {
				fmt.Fprintln(os.Stderr,
					"[realip] WARNING: TRUSTED_PROXY_CIDRS not set in production.")
			}
		}
		for _, p := range strings.Split(raw, ",") {
			p = strings.TrimSpace(p)
			if p == "" {
				continue
			}
			if _, n, err := net.ParseCIDR(p); err == nil {
				trustedNets = append(trustedNets, n)
			}
		}
	})
	return trustedNets
}

func isTrustedPeer(peer string) bool {
	ip := net.ParseIP(peer)
	if ip == nil {
		return false
	}
	for _, n := range trustedProxyNets() {
		if n.Contains(ip) {
			return true
		}
	}
	return false
}

func RealIP() fiber.Handler {
	return func(c *fiber.Ctx) error {
		c.Locals(realIPLocal, pickIP(c))
		return c.Next()
	}
}

func pickIP(c *fiber.Ctx) string {
	peer := c.IP()
	if isTrustedPeer(peer) {
		if v := strings.TrimSpace(c.Get("CF-Connecting-IP")); v != "" && net.ParseIP(v) != nil {
			return v
		}
		if v := strings.TrimSpace(c.Get("X-Forwarded-For")); v != "" {
			if i := strings.IndexByte(v, ','); i >= 0 {
				v = strings.TrimSpace(v[:i])
			}
			if net.ParseIP(v) != nil {
				return v
			}
		}
	}
	return peer
}

func ResolveIP(c *fiber.Ctx) string {
	if v, ok := c.Locals(realIPLocal).(string); ok && v != "" {
		return v
	}
	return c.IP()
}
