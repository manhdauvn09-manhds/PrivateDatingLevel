package handler

import (
	"github.com/gofiber/fiber/v2"

	"github.com/privatedating/profile-svc/internal/model"
	"github.com/privatedating/profile-svc/internal/repository"
	"github.com/privatedating/profile-svc/internal/service"
)

// BlockHandler serves trust/safety endpoints around dating_zone.blocks.
//
// Endpoints (all require JWT — registered under api.Group("/api/v1") with
// the standard Authenticate middleware in main.go):
//
//   GET    /api/v1/profile/blocks         — list users I have blocked
//   POST   /api/v1/profile/blocks         — block a user
//   DELETE /api/v1/profile/blocks         — unblock single OR all (body)
//
// The matching-svc scoring query already filters `blocks` (see
// matching-svc/internal/service/scoring_service.go), so the create call here
// is enough to make a blocked user disappear from suggestions on the next
// refresh. Room-svc still needs an explicit check before accepting friend
// requests — that lives in friend_request flow, not this handler.
type BlockHandler struct {
	repo      *repository.BlockRepository
	avatarSvc *service.AvatarService
}

// NewBlockHandler wires the dependencies — repo for DB access, avatarSvc to
// pre-sign avatar URLs before they leave the service.
func NewBlockHandler(repo *repository.BlockRepository, avatarSvc *service.AvatarService) *BlockHandler {
	return &BlockHandler{repo: repo, avatarSvc: avatarSvc}
}

// List handles GET /api/v1/profile/blocks.
func (h *BlockHandler) List(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	ctx := c.UserContext()

	rows, err := h.repo.List(ctx, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to load block list",
		})
	}

	// Pre-sign avatar URLs for each row that has an upload-type avatar. Done
	// per-row rather than via JOIN so failures on one user (e.g. missing key
	// in MinIO) don't poison the whole list.
	for i := range rows {
		if rows[i].AvatarType == "upload" && rows[i].AvatarKey != "" {
			if url, err := h.avatarSvc.GetPresignedURL(ctx, rows[i].AvatarKey); err == nil {
				rows[i].AvatarKey = url
			}
		}
	}

	return c.JSON(model.BlockListResponse{
		Data:  rows,
		Total: len(rows),
	})
}

// Create handles POST /api/v1/profile/blocks.
//
// `source` defaults to "manual"; the report flow can pass "post_report" so
// admin tooling can later split telemetry on chained-from-report vs cold
// blocks. Unknown source values are rejected (DB ENUM would reject anyway,
// but we want a 400 instead of 500).
func (h *BlockHandler) Create(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req model.CreateBlockRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	if req.UserID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "missing_user_id",
			"message": "userId is required",
		})
	}
	if req.UserID == userID {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "self_block",
			"message": "Cannot block yourself",
		})
	}

	source := req.Source
	switch source {
	case "":
		source = "manual"
	case "manual", "post_report":
		// allowed for normal users; "admin" stays out of the public API.
	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_source",
			"message": "source must be 'manual' or 'post_report'",
		})
	}

	if err := h.repo.Create(c.UserContext(), userID, req.UserID, source); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to block user",
		})
	}
	return c.JSON(fiber.Map{"status": "ok"})
}

// Delete handles DELETE /api/v1/profile/blocks.
//
// Two modes carried in the body:
//
//   { "userId": "..." }   - unblock a single user
//   { "all": true }       - clear every block I created (Settings → Xoá toàn bộ)
//
// The single-user mode is idempotent: deleting a non-existent block returns
// 200 with status=ok rather than 404, so the FE doesn't need to know whether
// the relationship actually existed.
func (h *BlockHandler) Delete(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req model.DeleteBlockRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}

	if req.All {
		cleared, err := h.repo.DeleteAll(c.UserContext(), userID)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error":   "db_error",
				"message": "Failed to clear block list",
			})
		}
		return c.JSON(fiber.Map{"status": "ok", "cleared": cleared})
	}

	if req.UserID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "missing_user_id",
			"message": "userId is required unless all=true",
		})
	}

	if err := h.repo.Delete(c.UserContext(), userID, req.UserID); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to unblock user",
		})
	}
	return c.JSON(fiber.Map{"status": "ok"})
}
