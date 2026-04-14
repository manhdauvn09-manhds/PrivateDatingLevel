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

func (h *Hub) Register(userID string, conn *websocket.Conn) *Client {
	client := &Client{
		UserID: userID,
		Conn:   conn,
		Send:   make(chan []byte, 256),
		Hub:    h,
	}
	h.mu.Lock()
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
	defer h.Unregister(userID)

	// Keep online status refreshed
	ticker := time.NewTicker(2 * time.Minute)
	defer ticker.Stop()

	// Write pump (send messages to client)
	go func() {
		for {
			select {
			case msg, ok := <-client.Send:
				if !ok {
					return
				}
				if err := c.WriteMessage(websocket.TextMessage, msg); err != nil {
					return
				}
			case <-ticker.C:
				ctx := context.Background()
				h.rdb.Set(ctx, fmt.Sprintf("online_status:%s", userID), "1", 5*time.Minute)
				// Send ping
				if err := c.WriteMessage(websocket.PingMessage, nil); err != nil {
					return
				}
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
