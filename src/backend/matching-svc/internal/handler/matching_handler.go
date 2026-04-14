package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/matching-svc/internal/model"
	"github.com/privatedating/matching-svc/internal/repository"
	"github.com/privatedating/matching-svc/internal/service"
)

const (
	suggestionsTTL    = 5 * time.Minute
	cacheKeyPrefix    = "suggestions:"
	maxSuggestionsLimit = 50
)

// MatchingHandler wires the HTTP layer to the matching repository, scoring service and Redis cache.
type MatchingHandler struct {
	repo       *repository.MatchingRepository
	scoringSvc *service.ScoringService
	redis      *redis.Client
}

// NewMatchingHandler creates a MatchingHandler.
func NewMatchingHandler(repo *repository.MatchingRepository, scoringSvc *service.ScoringService, rdb *redis.Client) *MatchingHandler {
	return &MatchingHandler{repo: repo, scoringSvc: scoringSvc, redis: rdb}
}

// RegisterRoutes mounts all matching-svc routes onto the given Fiber app.
// Every route (except /health) requires a valid JWT, enforced by the JWT
// middleware that must be applied at the router level before calling this.
func (h *MatchingHandler) RegisterRoutes(app *fiber.App, jwtMiddleware fiber.Handler) {
	api := app.Group("/api/v1", jwtMiddleware)

	api.Get("/suggestions", h.GetSuggestions)
	api.Post("/interactions/like", h.LikeUser)
	api.Post("/interactions/skip", h.SkipUser)
	api.Post("/interactions/dismiss", h.DismissUser)
	api.Post("/suggestions/refresh", h.RefreshSuggestions)

	app.Get("/health", h.Health)
}

// extractUserID reads the authenticated user's ID from the Fiber context locals.
// The JWT middleware is expected to store it under the key "userID".
func extractUserID(c *fiber.Ctx) (string, error) {
	userID, ok := c.Locals("userID").(string)
	if !ok || userID == "" {
		return "", fiber.NewError(fiber.StatusUnauthorized, "missing user identity")
	}
	return userID, nil
}

// cacheKey returns the Redis key for a user's suggestions cache.
func cacheKey(userID string) string {
	return cacheKeyPrefix + userID
}

// GetSuggestions godoc
// GET /api/v1/suggestions
// Query params: limit, offset, gender, age_min, age_max
func (h *MatchingHandler) GetSuggestions(c *fiber.Ctx) error {
	userID, err := extractUserID(c)
	if err != nil {
		return err
	}

	// Build filter from query string.
	filter := model.FilterRequest{
		LookingForGender: c.Query("gender"),
		AgeMin:           c.Query("age_min"),
		AgeMax:           c.Query("age_max"),
		Limit:            parseIntQuery(c.Query("limit"), 20),
		Offset:           parseIntQuery(c.Query("offset"), 0),
	}

	// --- Redis cache check ---
	ctx := c.UserContext()
	key := cacheKey(userID)

	cached, err := h.redis.Get(ctx, key).Bytes()
	if err == nil {
		// Cache hit: return immediately.
		var resp model.SuggestionsResponse
		if jsonErr := json.Unmarshal(cached, &resp); jsonErr == nil {
			// Apply offset/limit to cached slice for subsequent pages.
			resp = paginateCached(resp, filter.Offset, filter.Limit)
			return c.JSON(resp)
		}
		// Corrupted cache entry — fall through to DB.
		log.Printf("warn: corrupted suggestions cache for %s, fetching from DB", userID)
	}

	// --- Cache miss: fetch from DB ---
	cards, total, err := h.repo.GetSuggestions(ctx, userID, filter)
	if err != nil {
		log.Printf("error: GetSuggestions for %s: %v", userID, err)
		return fiber.NewError(fiber.StatusInternalServerError, "failed to retrieve suggestions")
	}

	resp := model.SuggestionsResponse{
		Suggestions: cards,
		TotalCount:  total,
	}

	// Cache the full first-page result.
	if data, marshalErr := json.Marshal(resp); marshalErr == nil {
		if setErr := h.redis.Set(ctx, key, data, suggestionsTTL).Err(); setErr != nil {
			log.Printf("warn: could not cache suggestions for %s: %v", userID, setErr)
		}
	}

	return c.JSON(resp)
}

// LikeUser godoc
// POST /api/v1/interactions/like
// Body: {"to_user_id": "<uuid>"}
func (h *MatchingHandler) LikeUser(c *fiber.Ctx) error {
	userID, err := extractUserID(c)
	if err != nil {
		return err
	}

	var req model.InteractionRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
	}
	if strings.TrimSpace(req.ToUserID) == "" {
		return fiber.NewError(fiber.StatusBadRequest, "to_user_id is required")
	}

	ctx := c.UserContext()
	if err := h.repo.SaveMatchFeedback(ctx, userID, req.ToUserID, "request_sent"); err != nil {
		log.Printf("error: LikeUser feedback for %s→%s: %v", userID, req.ToUserID, err)
		return fiber.NewError(fiber.StatusInternalServerError, "failed to record like")
	}

	// Invalidate suggestions cache so the liked user won't reappear.
	if err := h.redis.Del(ctx, cacheKey(userID)).Err(); err != nil {
		log.Printf("warn: could not invalidate suggestions cache for %s: %v", userID, err)
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{"message": "like recorded"})
}

// SkipUser godoc
// POST /api/v1/interactions/skip
// Body: {"to_user_id": "<uuid>"}
func (h *MatchingHandler) SkipUser(c *fiber.Ctx) error {
	userID, err := extractUserID(c)
	if err != nil {
		return err
	}

	var req model.InteractionRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
	}
	if strings.TrimSpace(req.ToUserID) == "" {
		return fiber.NewError(fiber.StatusBadRequest, "to_user_id is required")
	}

	ctx := c.UserContext()

	if err := h.repo.SaveMatchFeedback(ctx, userID, req.ToUserID, "suggestion_skipped"); err != nil {
		log.Printf("error: SkipUser feedback for %s→%s: %v", userID, req.ToUserID, err)
		return fiber.NewError(fiber.StatusInternalServerError, "failed to record skip")
	}

	// Mark suggestion as dismissed so it won't appear in future queries.
	if err := h.repo.DismissSuggestion(ctx, userID, req.ToUserID); err != nil {
		log.Printf("warn: DismissSuggestion for %s→%s: %v", userID, req.ToUserID, err)
	}

	// Invalidate cache.
	if err := h.redis.Del(ctx, cacheKey(userID)).Err(); err != nil {
		log.Printf("warn: could not invalidate suggestions cache for %s: %v", userID, err)
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{"message": "skip recorded"})
}

// DismissUser godoc
// POST /api/v1/interactions/dismiss
// Body: {"to_user_id": "<uuid>"}
// Permanently hides the candidate from the user's suggestions.
func (h *MatchingHandler) DismissUser(c *fiber.Ctx) error {
	userID, err := extractUserID(c)
	if err != nil {
		return err
	}

	var req model.InteractionRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
	}
	if strings.TrimSpace(req.ToUserID) == "" {
		return fiber.NewError(fiber.StatusBadRequest, "to_user_id is required")
	}

	ctx := c.UserContext()

	if err := h.repo.SaveMatchFeedback(ctx, userID, req.ToUserID, "dismissed"); err != nil {
		log.Printf("error: DismissUser feedback for %s→%s: %v", userID, req.ToUserID, err)
		return fiber.NewError(fiber.StatusInternalServerError, "failed to record dismiss")
	}

	if err := h.repo.DismissSuggestion(ctx, userID, req.ToUserID); err != nil {
		log.Printf("error: DismissSuggestion (permanent) for %s→%s: %v", userID, req.ToUserID, err)
		return fiber.NewError(fiber.StatusInternalServerError, "failed to dismiss suggestion")
	}

	// Invalidate cache.
	if err := h.redis.Del(ctx, cacheKey(userID)).Err(); err != nil {
		log.Printf("warn: could not invalidate suggestions cache for %s: %v", userID, err)
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{"message": "suggestion dismissed"})
}

// RefreshSuggestions godoc
// POST /api/v1/suggestions/refresh
// Invalidates the Redis cache and recomputes match scores so the next GET
// /suggestions fetches freshly scored candidates.
func (h *MatchingHandler) RefreshSuggestions(c *fiber.Ctx) error {
	userID, err := extractUserID(c)
	if err != nil {
		return err
	}

	ctx := c.UserContext()

	// Recompute match scores for this user asynchronously.
	go func() {
		if err := h.scoringSvc.ComputeScoresForUser(context.Background(), userID); err != nil {
			log.Printf("warn: score recomputation failed for %s: %v", userID, err)
		}
	}()

	// Invalidate cache so next GET fetches freshly scored candidates.
	if err := h.redis.Del(ctx, cacheKey(userID)).Err(); err != nil {
		log.Printf("warn: could not invalidate suggestions cache for %s: %v", userID, err)
		return fiber.NewError(fiber.StatusInternalServerError, "failed to refresh cache")
	}

	return c.Status(fiber.StatusOK).JSON(fiber.Map{"message": "suggestions cache refreshed"})
}

// Health godoc
// GET /health
func (h *MatchingHandler) Health(c *fiber.Ctx) error {
	ctx := context.Background()
	redisOK := "ok"
	if err := h.redis.Ping(ctx).Err(); err != nil {
		redisOK = fmt.Sprintf("error: %v", err)
	}

	return c.JSON(fiber.Map{
		"status":    "ok",
		"service":   "matching-svc",
		"timestamp": time.Now().UTC().Format(time.RFC3339),
		"redis":     redisOK,
	})
}

// --- helpers ---

// parseIntQuery parses a query-string integer, returning fallback on failure.
func parseIntQuery(s string, fallback int) int {
	if s == "" {
		return fallback
	}
	v, err := strconv.Atoi(s)
	if err != nil || v < 0 {
		return fallback
	}
	if v > maxSuggestionsLimit {
		return maxSuggestionsLimit
	}
	return v
}

// paginateCached applies offset and limit to an already-fetched response so
// that subsequent pages can be served from cache without a DB round-trip.
func paginateCached(resp model.SuggestionsResponse, offset, limit int) model.SuggestionsResponse {
	all := resp.Suggestions
	if offset >= len(all) {
		resp.Suggestions = []model.SuggestionCard{}
		return resp
	}
	end := offset + limit
	if end > len(all) {
		end = len(all)
	}
	resp.Suggestions = all[offset:end]
	return resp
}
