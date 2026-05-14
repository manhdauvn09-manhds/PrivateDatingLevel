package websocket

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"time"

	"github.com/gofiber/websocket/v2"
	"github.com/redis/go-redis/v9"
)

type Client struct {
	UserID string
	Conn   *websocket.Conn
	Send   chan []byte
	Hub    *Hub
}

// PHASE-19-db2: cap concurrent WS clients to avoid unbounded map → OOM.
// 10k is generous for a single-node deploy; multi-node scales via Redis Pub/Sub fanout.
const MaxClients = 10_000

type Hub struct {
	mu      sync.RWMutex
	clients map[string]*Client // userID -> Client
	rdb     *redis.Client
}

type WSMessage struct {
	Type    string      `json:"type"`
	Payload interface{} `json:"payload"`
}

func NewHub(rdb *redis.Client) *Hub {
	return &Hub{
		clients: make(map[string]*Client),
		rdb:     rdb,
	}
}

// Register returns nil + false when the hub has reached MaxClients capacity;
// caller must close the conn cleanly in that case.
func (h *Hub) Register(userID string, conn *websocket.Conn) *Client {
	h.mu.Lock()
	// Replace existing session for same user (single-session-per-user policy).
	if existing, ok := h.clients[userID]; ok {
		close(existing.Send)
		delete(h.clients, userID)
	}
	if len(h.clients) >= MaxClients {
		h.mu.Unlock()
		log.Printf("WS: hub at capacity (%d) — rejecting user %s", MaxClients, userID)
		return nil
	}
	client := &Client{
		UserID: userID,
		Conn:   conn,
		Send:   make(chan []byte, 256),
		Hub:    h,
	}
	h.clients[userID] = client
	h.mu.Unlock()

	// Set online status in Redis (TTL 5 min)
	ctx := context.Background()
	h.rdb.Set(ctx, fmt.Sprintf("online_status:%s", userID), "1", 5*time.Minute)
	log.Printf("WS: user %s connected", userID)
	return client
}

func (h *Hub) Unregister(userID string) {
	h.mu.Lock()
	if client, ok := h.clients[userID]; ok {
		close(client.Send)
		delete(h.clients, userID)
	}
	h.mu.Unlock()

	// Remove online status
	ctx := context.Background()
	h.rdb.Del(ctx, fmt.Sprintf("online_status:%s", userID))
	log.Printf("WS: user %s disconnected", userID)
}

func (h *Hub) SendToUser(userID string, msg WSMessage) {
	h.mu.RLock()
	client, ok := h.clients[userID]
	h.mu.RUnlock()
	if !ok {
		return
	}
	data, err := json.Marshal(msg)
	if err != nil {
		return
	}
	select {
	case client.Send <- data:
	default:
		// Client buffer full, drop message
		log.Printf("WS: dropped message for user %s (buffer full)", userID)
	}
}

func (h *Hub) IsOnline(userID string) bool {
	h.mu.RLock()
	_, ok := h.clients[userID]
	h.mu.RUnlock()
	return ok
}

// HandleClient manages a single WebSocket connection's read/write
func (h *Hub) HandleClient(c *websocket.Conn, userID string) {
	client := h.Register(userID, c)
	if client == nil {
		// Hub at capacity — close cleanly.
		_ = c.WriteMessage(websocket.CloseMessage, []byte{})
		_ = c.Close()
		return
	}
	defer h.Unregister(userID)

	// PHASE-19-sec6: cap inbound frame size + idle deadline.
	const maxInboundBytes = 8 * 1024 // chat msg << 8KB
	const pongWait = 90 * time.Second
	const pingPeriod = 30 * time.Second
	c.SetReadLimit(maxInboundBytes)
	_ = c.SetReadDeadline(time.Now().Add(pongWait))
	c.SetPongHandler(func(string) error {
		return c.SetReadDeadline(time.Now().Add(pongWait))
	})

	// Keep online status refreshed
	ticker := time.NewTicker(2 * time.Minute)
	defer ticker.Stop()
	pingTicker := time.NewTicker(pingPeriod)
	defer pingTicker.Stop()

	// Write pump (send messages to client). PHASE-19-sec6: panic recover so a
	// single client error never tears the whole svc down.
	go func() {
		defer func() {
			if r := recover(); r != nil {
				log.Printf("WS write pump panic for user %s: %v", userID, r)
			}
		}()
		for {
			select {
			case msg, ok := <-client.Send:
				if !ok {
					return
				}
				if err := c.WriteMessage(websocket.TextMessage, msg); err != nil {
					return
				}
			case <-pingTicker.C:
				if err := c.WriteMessage(websocket.PingMessage, nil); err != nil {
					return
				}
			case <-ticker.C:
				ctx := context.Background()
				h.rdb.Set(ctx, fmt.Sprintf("online_status:%s", userID), "1", 5*time.Minute)
			}
		}
	}()

	// Read pump (receive messages from client - mostly for ping/pong keepalive)
	for {
		_, _, err := c.ReadMessage()
		if err != nil {
			break
		}
	}
}
