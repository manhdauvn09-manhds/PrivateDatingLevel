// PHASE-19-sec3: real-IP middleware with trusted-proxy validation.
// CF-Connecting-IP / X-Forwarded-For are ONLY trusted if c.IP() (TCP peer) is
// in env TRUSTED_PROXY_CIDRS (CSV of CIDRs). Otherwise we fall back to c.IP()
// to prevent header spoofing from arbitrary clients.
package middleware

import (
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
			// PHASE-19-sec5: tightened default — loopback only.
			// Anything else (docker bridge, RFC1918) MUST be opt-in via env so
			// production can scope to nginx container IP exactly. Default-trust
			// of 172.16/12 covered the docker default bridge, letting any
			// container spoof CF-Connecting-IP if it could reach the svc.
			raw = "127.0.0.0/8"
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
		ip := pickIP(c)
		c.Locals(realIPLocal, ip)
		return c.Next()
	}
}

func pickIP(c *fiber.Ctx) string {
	peer := c.IP()
	// Only trust forwarded headers when the immediate peer is a known proxy.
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
