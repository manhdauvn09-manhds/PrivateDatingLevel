// PHASE-19-sec: Redis-backed sliding-window rate limiter for Fiber.
package middleware

import (
	"fmt"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/redis/go-redis/v9"
)

func RateLimit(rdb *redis.Client, n int64, window time.Duration) fiber.Handler {
	return func(c *fiber.Ctx) error {
		ip := ResolveIP(c)
		key := fmt.Sprintf("rate:%s:%s", c.Path(), ip)

		now := time.Now()
		windowStart := now.Add(-window)

		// PHASE-19-db: propagate request context — client disconnect → cancel Redis pipeline.
		ctx := c.UserContext()
		pipe := rdb.Pipeline()
		pipe.ZRemRangeByScore(ctx, key, "0", fmt.Sprintf("%d", windowStart.UnixNano()))
		pipe.ZAdd(ctx, key, redis.Z{
			Score:  float64(now.UnixNano()),
			Member: fmt.Sprintf("%d", now.UnixNano()),
		})
		countCmd := pipe.ZCard(ctx, key)
		pipe.Expire(ctx, key, window*2)

		if _, err := pipe.Exec(ctx); err != nil {
			return c.Next()
		}
		if countCmd.Val() > n {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
				"error":   "rate_limit_exceeded",
				"message": "Too many requests",
			})
		}
		return c.Next()
	}
}
