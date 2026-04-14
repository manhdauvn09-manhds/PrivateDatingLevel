package handler

import (
	"errors"
	"log"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/privatedating/identity-svc/internal/middleware"
	"github.com/privatedating/identity-svc/internal/model"
	"github.com/privatedating/identity-svc/internal/repository"
)

// IdentityHandler wires together the Fiber routes for identity operations.
type IdentityHandler struct {
	repo repository.IdentityRepo
}

// NewIdentityHandler creates a new IdentityHandler.
func NewIdentityHandler(repo repository.IdentityRepo) *IdentityHandler {
	return &IdentityHandler{repo: repo}
}

// RegisterRoutes attaches all identity routes to the provided Fiber app.
// jwtAuth must be a valid Fiber middleware created by middleware.NewJWTAuth.
func (h *IdentityHandler) RegisterRoutes(app *fiber.App, jwtAuth fiber.Handler) {
	app.Get("/health", h.Health)

	api := app.Group("/api/v1/identity", jwtAuth)
	api.Get("/status", h.GetStatus)
	api.Post("/verify", h.SubmitVerification)
	api.Get("/check-reverify", h.CheckReverify)
}

// Health godoc
// GET /health
func (h *IdentityHandler) Health(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{
		"service": "identity-svc",
		"status":  "ok",
		"time":    time.Now().UTC(),
	})
}

// GetStatus godoc
// GET /api/v1/identity/status
// Returns the current verification status for the authenticated user.
func (h *IdentityHandler) GetStatus(c *fiber.Ctx) error {
	userID := middleware.GetUserID(c)
	if userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(errResp("missing user identity"))
	}

	rec, err := h.repo.GetByUserID(c.Context(), userID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(errResp("identity record not found"))
		}
		log.Printf("identity.GetStatus: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(errResp("internal server error"))
	}

	return c.JSON(model.VerificationStatusResponse{
		Status:                rec.VerificationStatus,
		LastVerifiedAt:        rec.LastVerifiedAt,
		NextVerificationDueAt: rec.NextVerificationDueAt,
		Message:               statusMessage(rec.VerificationStatus),
	})
}

// SubmitVerification godoc
// POST /api/v1/identity/verify
// Accepts demographic information and creates or updates an identity record.
func (h *IdentityHandler) SubmitVerification(c *fiber.Ctx) error {
	userID := middleware.GetUserID(c)
	if userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(errResp("missing user identity"))
	}

	var req model.VerifyRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(errResp("invalid request body"))
	}

	// Validate fields.
	if !model.ValidAgeBuckets[req.AgeBucket] {
		return c.Status(fiber.StatusBadRequest).JSON(errResp("invalid age_bucket value"))
	}
	if !model.ValidMaritalStatuses[req.MaritalStatus] {
		return c.Status(fiber.StatusBadRequest).JSON(errResp("invalid marital_status value"))
	}

	// Load existing record to capture old status for audit log.
	existing, err := h.repo.GetByUserID(c.Context(), userID)
	oldStatus := ""
	if err != nil && !errors.Is(err, repository.ErrNotFound) {
		log.Printf("identity.SubmitVerification get existing: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(errResp("internal server error"))
	}
	if existing != nil {
		oldStatus = existing.VerificationStatus
	}

	now := time.Now().UTC()
	nextDue := now.AddDate(0, 0, 180)

	rec := &model.IdentityRecord{
		ID:                    uuid.New().String(),
		UserPseudoID:          userID,
		VerificationStatus:    model.StatusPending,
		MaritalStatus:         req.MaritalStatus,
		AgeBucket:             req.AgeBucket,
		GenderFromHR:          req.Gender,
		GenderSource:          model.GenderSourceSelf,
		LastVerifiedAt:        now,
		NextVerificationDueAt: nextDue,
		IsActive:              true,
	}

	if existing != nil {
		rec.ID = existing.ID
		rec.EmailFingerprint = existing.EmailFingerprint
	}

	if err = h.repo.UpsertIdentityRecord(c.Context(), rec); err != nil {
		log.Printf("identity.SubmitVerification upsert: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(errResp("failed to save identity record"))
	}

	// Persist audit log entry.
	if auditErr := h.repo.InsertAuditLog(
		c.Context(),
		rec.ID,
		"verification_submitted",
		oldStatus,
		model.StatusPending,
		userID,
	); auditErr != nil {
		// Non-fatal: log but don't fail the request.
		log.Printf("identity.SubmitVerification audit log: %v", auditErr)
	}

	return c.Status(fiber.StatusAccepted).JSON(model.VerificationStatusResponse{
		Status:                model.StatusPending,
		LastVerifiedAt:        now,
		NextVerificationDueAt: nextDue,
		Message:               statusMessage(model.StatusPending),
	})
}

// CheckReverify godoc
// GET /api/v1/identity/check-reverify
// Returns whether the authenticated user needs to re-verify their identity.
func (h *IdentityHandler) CheckReverify(c *fiber.Ctx) error {
	userID := middleware.GetUserID(c)
	if userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(errResp("missing user identity"))
	}

	needed, err := h.repo.CheckNeedsReverification(c.Context(), userID)
	if err != nil {
		log.Printf("identity.CheckReverify: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(errResp("internal server error"))
	}

	msg := "Your identity is up to date."
	if needed {
		msg = "Reverification is required."
	}

	return c.JSON(fiber.Map{
		"needs_reverification": needed,
		"message":              msg,
	})
}

// ---------- internal helpers ----------

func errResp(msg string) fiber.Map {
	return fiber.Map{"error": msg}
}

func statusMessage(status string) string {
	switch status {
	case model.StatusPending:
		return "Your verification is being reviewed."
	case model.StatusVerified:
		return "Your identity has been verified."
	case model.StatusFailed:
		return "Verification failed. Please re-submit with accurate information."
	case model.StatusDeactivated:
		return "Your account has been deactivated."
	case model.StatusSuspended:
		return "Your account has been suspended."
	default:
		return "Unknown verification status."
	}
}
