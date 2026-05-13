package handler

import (
	"bufio"
	"context"
	"fmt"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/redis/go-redis/v9"
)

// SSEHandler streams server-sent notification events to a single user via the
// Redis Pub/Sub channel `notify:{userID}`. The endpoint is mounted at
// GET /api/v1/sse/notifications and is gated by the standard JWT middleware.
type SSEHandler struct {
	rdb *redis.Client
}

// NewSSEHandler returns a new handler bound to the supplied Redis client.
func NewSSEHandler(rdb *redis.Client) *SSEHandler {
	return &SSEHandler{rdb: rdb}
}

// Stream is the Fiber handler. It sets SSE headers, subscribes to the user's
// notification channel and streams every published payload until the client
// disconnects or the context is cancelled. A 25-second heartbeat keeps proxies
// from timing the connection out.
func (h *SSEHandler) Stream(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(string)
	if !ok || userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	c.Set("Content-Type", "text/event-stream")
	c.Set("Cache-Control", "no-cache, no-transform")
	c.Set("Connection", "keep-alive")
	c.Set("X-Accel-Buffering", "no") // disable nginx buffering

	channel := fmt.Sprintf("notify:%s", userID)

	c.Context().SetBodyStreamWriter(func(w *bufio.Writer) {
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()

		sub := h.rdb.Subscribe(ctx, channel)
		defer sub.Close()

		// Flush an initial comment so the client knows the stream is open.
		if _, err := fmt.Fprintf(w, ":connected user=%s\n\n", userID); err != nil {
			return
		}
		if err := w.Flush(); err != nil {
			return
		}

		ch := sub.Channel()
		ticker := time.NewTicker(25 * time.Second) // heartbeat
		defer ticker.Stop()

		for {
			select {
			case msg, open := <-ch:
				if !open {
					return
				}
				if _, err := fmt.Fprintf(w, "event: notification\ndata: %s\n\n", msg.Payload); err != nil {
					return
				}
				if err := w.Flush(); err != nil {
					return
				}
			case <-ticker.C:
				if _, err := fmt.Fprint(w, ": keep-alive\n\n"); err != nil {
					return
				}
				if err := w.Flush(); err != nil {
					return
				}
			}
		}
	})

	return nil
}
