package middleware

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/auth-svc/internal/model"
)

const (
	// windowSize is the sliding window duration.
	windowSize = time.Second
	// maxRequests is the maximum number of requests allowed per window per IP.
	maxRequests = 10
)

// RateLimit returns a Gin middleware implementing a Redis-backed sliding window
// rate limiter keyed on "rate:{endpoint}:{ip}".
//
// The sliding window is approximated with a sorted set: each request timestamp
// is added as a member, old entries outside the window are removed, and the
// current count is compared against maxRequests.
func RateLimit(rdb *redis.Client) gin.HandlerFunc {
	return func(c *gin.Context) {
		ip := c.ClientIP()
		endpoint := c.FullPath()
		if endpoint == "" {
			endpoint = c.Request.URL.Path
		}
		key := fmt.Sprintf("rate:%s:%s", endpoint, ip)

		now := time.Now()
		windowStart := now.Add(-windowSize)

		ctx := context.Background()

		pipe := rdb.Pipeline()

		// Remove members outside the current window.
		pipe.ZRemRangeByScore(ctx, key, "0", fmt.Sprintf("%d", windowStart.UnixNano()))

		// Add the current request.
		pipe.ZAdd(ctx, key, redis.Z{
			Score:  float64(now.UnixNano()),
			Member: fmt.Sprintf("%d", now.UnixNano()),
		})

		// Count remaining members (requests within the window).
		countCmd := pipe.ZCard(ctx, key)

		// Set TTL so the key auto-expires after one window with no activity.
		pipe.Expire(ctx, key, windowSize*2)

		_, err := pipe.Exec(ctx)
		if err != nil {
			// On Redis failure, fail open to avoid blocking legitimate traffic.
			c.Next()
			return
		}

		count := countCmd.Val()
		if count > maxRequests {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, model.ErrorResponse{
				Error:   "rate_limit_exceeded",
				Message: "Too many requests – please slow down",
			})
			return
		}

		c.Next()
	}
}
