// PHASE-19-sec8: Idempotency-Key middleware (opt-in via header).
//
// Client sends `Idempotency-Key: <unique-uuid-or-similar>` on mutating POSTs.
// Server SETNX a Redis key keyed by (user_id, idem_key) with 60s TTL. Repeat
// requests with the same key within 60s receive 409 Conflict — protects
// against double-submit (network retry / impatient user double-click).
//
// Not used for read endpoints. Caller must mount AFTER JWT auth so c.Locals
// has user_id; otherwise the dedup key would be unkeyed by user and global.
package middleware

import (
	"context"
	"fmt"
	"regexp"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/redis/go-redis/v9"
)

const (
	// Reasonable bounds — UUIDs are 36 chars; allow up to 64 for ULID/nanoid.
	idemKeyMin = 8
	idemKeyMax = 64
	idemTTL    = 60 * time.Second
)

// Conservative character class; reject control chars / weird inputs.
var idemKeyRe = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)

func IdempotencyKey(rdb *redis.Client) fiber.Handler {
	return func(c *fiber.Ctx) error {
		key := c.Get("Idempotency-Key")
		if key == "" {
			// Opt-in: no key → no dedup. Caller's choice.
			return c.Next()
		}
		if len(key) < idemKeyMin || len(key) > idemKeyMax || !idemKeyRe.MatchString(key) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "invalid_idempotency_key",
				"message": "Idempotency-Key must be 8-64 chars [A-Za-z0-9._-]",
			})
		}

		userID, _ := c.Locals("user_id").(string)
		if userID == "" {
			// Mount order bug — must be after auth.
			return c.Next()
		}

		// SETNX with TTL — atomic check-and-set.
		redisKey := fmt.Sprintf("idem:%s:%s:%s", userID, c.Path(), key)
		ctx := context.Background()
		set, err := rdb.SetNX(ctx, redisKey, "1", idemTTL).Result()
		if err != nil {
			// Fail open: Redis down ≠ block users. Same posture as ratelimit.
			return c.Next()
		}
		if !set {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error":   "duplicate_request",
				"message": "Yêu cầu trùng lặp — vui lòng đợi vài giây.",
			})
		}
		return c.Next()
	}
}
