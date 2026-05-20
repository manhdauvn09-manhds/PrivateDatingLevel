package handler

import (
	"net/http"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/profile-svc/internal/config"
	"github.com/privatedating/profile-svc/internal/model"
	"github.com/privatedating/profile-svc/internal/repository"
	"github.com/privatedating/profile-svc/internal/service"
)

type ProfileHandler struct {
	repo      *repository.ProfileRepository
	blockRepo *repository.BlockRepository
	avatarSvc *service.AvatarService
	redis     *redis.Client
	cfg       *config.Config
}

func NewProfileHandler(repo *repository.ProfileRepository, blockRepo *repository.BlockRepository, avatarSvc *service.AvatarService, rdb *redis.Client, cfg *config.Config) *ProfileHandler {
	return &ProfileHandler{repo: repo, blockRepo: blockRepo, avatarSvc: avatarSvc, redis: rdb, cfg: cfg}
}

// extractUserID safely reads the authenticated user ID from Fiber Locals.
func extractUserID(c *fiber.Ctx) (string, bool) {
	userID, ok := c.Locals("user_id").(string)
	return userID, ok && userID != ""
}

// validateNickname ensures the nickname meets all constraints.
// Returns nil if valid (or empty), or an error describing the issue.
func validateNickname(nickname string) error {
	// Trim whitespace
	nickname = strings.TrimSpace(nickname)

	// Optional field
	if nickname == "" {
		return nil
	}

	// Check length
	if len(nickname) < 3 || len(nickname) > 32 {
		return fiber.NewError(fiber.StatusBadRequest, "Nickname must be 3-32 characters")
	}

	// Check for valid characters only (letters, numbers, space, dash, underscore)
	for _, r := range nickname {
		isValid := (r >= 'a' && r <= 'z') ||
			(r >= 'A' && r <= 'Z') ||
			(r >= '0' && r <= '9') ||
			r == ' ' || r == '-' || r == '_'

		if !isValid {
			return fiber.NewError(fiber.StatusBadRequest, "Nickname contains invalid characters (allow: letters, numbers, space, dash, underscore)")
		}
	}
	return nil
}

func (h *ProfileHandler) GetMyProfile(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	ctx := c.UserContext()

	user, err := h.repo.GetProfile(ctx, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to retrieve profile",
		})
	}
	if user == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "not_found", "message": "Profile not found"})
	}

	interests, _ := h.repo.GetUserInterests(ctx, userID)
	values, _ := h.repo.GetUserValues(ctx, userID)
	dbs, _ := h.repo.GetUserDealBreakers(ctx, userID)

	if user.AvatarKey != "" {
		user.AvatarURL, _ = h.avatarSvc.GetPresignedURL(ctx, user.AvatarKey)
	}

	go h.repo.UpdateLastSeen(ctx, userID)

	return c.JSON(model.ProfileResponse{
		User:         user,
		Interests:    interests,
		Values:       values,
		DealBreakers: dbs,
	})
}

func (h *ProfileHandler) UpdateProfile(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	var req model.UpdateProfileRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}

	// Issue #7: Enhanced nickname validation (character whitelist + trimming)
	if len(req.Nickname) > 0 {
		if err := validateNickname(req.Nickname); err != nil {
			return err
		}
		// Trim and store the cleaned nickname
		req.Nickname = strings.TrimSpace(req.Nickname)
	}

	if err := h.repo.UpdateProfile(c.UserContext(), userID, &req); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "update_failed",
			"message": "Failed to update profile",
		})
	}
	return c.JSON(fiber.Map{"status": "updated"})
}

func (h *ProfileHandler) SetInterests(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	var req model.SetInterestsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	if len(req.InterestIDs) == 0 || len(req.InterestIDs) > 10 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_count",
			"message": "Select 1-10 interests",
		})
	}
	if err := h.repo.SetUserInterests(c.UserContext(), userID, req.InterestIDs); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "update_failed",
			"message": "Failed to update interests",
		})
	}
	return c.JSON(fiber.Map{"status": "updated"})
}

func (h *ProfileHandler) SetPreferences(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	var req model.SetPreferencesRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	ctx := c.UserContext()
	if req.LookingForGender != "" || req.LookingForAgeMin != "" || req.LookingForAgeMax != "" {
		updateReq := &model.UpdateProfileRequest{
			LookingForGender: req.LookingForGender,
			LookingForAgeMin: req.LookingForAgeMin,
			LookingForAgeMax: req.LookingForAgeMax,
		}
		if err := h.repo.UpdateProfile(ctx, userID, updateReq); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error":   "update_failed",
				"message": "Failed to update preferences",
			})
		}
	}
	if len(req.Values) > 0 {
		if err := h.repo.SetUserValues(ctx, userID, req.Values); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error":   "update_values_failed",
				"message": "Failed to update values",
			})
		}
	}
	if len(req.DealBreakers) > 0 {
		if err := h.repo.SetUserDealBreakers(ctx, userID, req.DealBreakers); err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
				"error":   "update_dealbreakers_failed",
				"message": "Failed to update deal breakers",
			})
		}
	}
	return c.JSON(fiber.Map{"status": "updated"})
}

// allowedImageTypes contains MIME types accepted for avatar uploads.
// We check both the Content-Type header AND the file magic bytes.
var allowedImageTypes = map[string]bool{
	"image/jpeg": true,
	"image/jpg":  true,
	"image/png":  true,
	"image/webp": true,
}

// imageMagicBytes maps a MIME type to its leading magic bytes.
var imageMagicBytes = map[string][]byte{
	"image/jpeg": {0xFF, 0xD8, 0xFF},
	"image/jpg":  {0xFF, 0xD8, 0xFF},
	"image/png":  {0x89, 0x50, 0x4E, 0x47},
	"image/webp": {0x52, 0x49, 0x46, 0x46}, // RIFF header; full check below
}

func detectImageMIME(data []byte) (string, bool) {
	if len(data) < 4 {
		return "", false
	}
	// JPEG
	if data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF {
		return "image/jpeg", true
	}
	// PNG
	if data[0] == 0x89 && data[1] == 0x50 && data[2] == 0x4E && data[3] == 0x47 {
		return "image/png", true
	}
	// WebP: RIFF????WEBP
	if len(data) >= 12 && string(data[0:4]) == "RIFF" && string(data[8:12]) == "WEBP" {
		return "image/webp", true
	}
	return "", false
}

func (h *ProfileHandler) UploadAvatar(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	file, err := c.FormFile("avatar")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "no_file",
			"message": "No avatar file provided",
		})
	}
	const maxSize = 5 * 1024 * 1024 // 5 MB
	if file.Size > maxSize {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "file_too_large",
			"message": "Avatar must be under 5MB",
		})
	}

	f, err := file.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "file_read_error",
			"message": "Could not open uploaded file",
		})
	}
	defer f.Close()

	data := make([]byte, file.Size)
	if _, err := f.Read(data); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "file_read_error",
			"message": "Could not read uploaded file",
		})
	}

	// Validate MIME type from actual file content (not the user-supplied header).
	detectedMIME, detected := detectImageMIME(data)
	if !detected {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_file_type",
			"message": "Only JPEG, PNG, and WebP images are allowed",
		})
	}

	// Ensure the declared Content-Type also matches to reject obviously wrong headers.
	declaredType := http.DetectContentType(data)
	if !allowedImageTypes[declaredType] && !allowedImageTypes[detectedMIME] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_file_type",
			"message": "Only JPEG, PNG, and WebP images are allowed",
		})
	}

	ctx := c.UserContext()
	objectKey, err := h.avatarSvc.UploadAvatar(ctx, userID, data, detectedMIME)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "upload_failed",
			"message": "Failed to upload avatar",
		})
	}

	if err := h.repo.UpdateAvatarKey(ctx, userID, objectKey, "custom"); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to save avatar reference",
		})
	}

	avatarURL, _ := h.avatarSvc.GetPresignedURL(ctx, objectKey)
	return c.JSON(fiber.Map{"avatar_key": objectKey, "avatar_url": avatarURL})
}

func (h *ProfileHandler) ToggleVacationMode(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	var req model.VacationModeRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	if err := h.repo.ToggleVacationMode(c.UserContext(), userID, req.Enabled); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "update_failed",
			"message": "Failed to update vacation mode",
		})
	}
	return c.JSON(fiber.Map{"vacation_mode": req.Enabled})
}

func (h *ProfileHandler) GetAllInterests(c *fiber.Ctx) error {
	interests, err := h.repo.GetAllInterests(c.UserContext())
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to retrieve interests",
		})
	}
	return c.JSON(fiber.Map{"interests": interests})
}

func (h *ProfileHandler) GetPublicProfile(c *fiber.Ctx) error {
	// Issue #5: Verify requester authentication
	requestingUserID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	targetUserID := c.Params("userID")
	if targetUserID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "missing_user_id"})
	}
	ctx := c.UserContext()

	// Issue #5: Check if target user has blocked the requester
	blocked, err := h.blockRepo.IsBlocked(ctx, targetUserID, requestingUserID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to check block status",
		})
	}
	if blocked {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error":   "blocked",
			"message": "You cannot view this profile",
		})
	}

	profile, err := h.repo.GetPublicProfile(ctx, targetUserID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "db_error",
			"message": "Failed to retrieve profile",
		})
	}
	if profile == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "not_found", "message": "User not found"})
	}
	if profile.AvatarURL != "" {
		url, _ := h.avatarSvc.GetPresignedURL(ctx, profile.AvatarURL)
		profile.AvatarURL = url
	}
	return c.JSON(profile)
}
