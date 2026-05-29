package handler

import (
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/privatedating/auth-svc/internal/model"
	"github.com/privatedating/auth-svc/internal/repository"
	"github.com/privatedating/auth-svc/internal/service"
)

// DevLoginRequest is the JSON body for POST /api/v1/auth/dev-login.
// The endpoint is gated by Config.DevLoginEnabled (false in production).
// PHASE-19-sec5: UserStatus is enum-restricted; arbitrary strings rejected.
type DevLoginRequest struct {
	Email      string `json:"email"      binding:"required,email"`
	UserStatus string `json:"user_status" binding:"omitempty,oneof=new verified pending deactivated"`
}

// isValidStateTransition validates user status transitions for dev login.
// Issue #15: Prevent invalid state transitions (e.g., new → deactivated)
func isValidStateTransition(currentStatus, newStatus string) error {
	// Allowed transitions map: currentStatus → []allowedNextStates
	transitions := map[string][]string{
		"new":         {"verified", "pending"},                // new user can become verified or pending
		"verified":    {"pending", "deactivated"},             // verified can become pending or deactivated
		"pending":     {"verified", "deactivated"},            // pending can become verified or deactivated
		"deactivated": {},                                      // deactivated cannot transition to anything
	}

	if allowed, exists := transitions[currentStatus]; exists {
		for _, state := range allowed {
			if state == newStatus {
				return nil // valid transition
			}
		}
		return fmt.Errorf("invalid_state_transition: cannot go from %q to %q", currentStatus, newStatus)
	}

	return fmt.Errorf("unknown_current_state: %q", currentStatus)
}

// DevLogin handles POST /api/v1/auth/dev-login.
//
// Behaviour:
//   - Returns 404 in non-dev environments (fail-closed) regardless of the
//     ENABLE_DEV_LOGIN flag.
//   - Mints a JWT pair for the supplied email by reusing the same identity /
//     user lookup-or-create path as a real OIDC callback.
//   - Status defaults to the existing user's status, falling back to "new"
//     for first-time accounts.
func (h *AuthHandler) DevLogin(c *gin.Context) {
	if !h.cfg.DevLoginEnabled {
		errorJSON(c, http.StatusNotFound, "not_found", "dev-login is disabled")
		return
	}

	var req DevLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		errorJSON(c, http.StatusBadRequest, "invalid_request", err.Error())
		return
	}

	ctx := c.Request.Context()
	// PHASE-19-sec7: double-check email format (gin binding already does basic check,
	// but the fingerprint pollution risk warrants belt-and-suspenders).
	if !service.IsValidEmail(req.Email) {
		errorJSON(c, http.StatusBadRequest, "invalid_email", "Email format is invalid")
		return
	}
	fingerprint := service.GenerateEmailFingerprint(req.Email, h.cfg.ServerPepper)

	identityRec, err := h.identityRepo.FindByEmailFingerprint(ctx, fingerprint)
	if err != nil {
		errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to look up identity record")
		return
	}

	var (
		userID     string
		userStatus string
	)

	if identityRec == nil {
		userID = uuid.NewString()
		newRec := &repository.IdentityRecord{
			EmailFingerprint:   fingerprint,
			UserPseudoID:       userID,
			VerificationStatus: "verified", // dev shortcut
			IsActive:           true,
		}
		if err := h.identityRepo.CreateIdentityRecord(ctx, newRec); err != nil {
			errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to create identity record")
			return
		}
		userStatus = "new"
		if err := h.userRepo.CreateUser(ctx, userID, userStatus); err != nil {
			// P0-#1: compensating delete keeps signup atomic across the two schemas.
			_ = h.identityRepo.DeleteByUserPseudoID(ctx, userID)
			errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to create user record")
			return
		}
	} else {
		if !identityRec.IsActive {
			errorJSON(c, http.StatusForbidden, "account_deactivated", "This account has been deactivated")
			return
		}
		userID = identityRec.UserPseudoID
		userStatus, err = h.userRepo.GetUserStatus(ctx, userID)
		if err != nil {
			errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to retrieve user status")
			return
		}
		if userStatus == "" {
			userStatus = "new"
		}
		// P0-#2: enforce account bans at login (mirrors Callback).
		if userStatus == "deactivated" || userStatus == "suspended" {
			errorJSON(c, http.StatusForbidden, "account_disabled", "This account has been disabled")
			return
		}
	}

	// Issue #15: Validate state transitions
	if req.UserStatus != "" {
		if err := isValidStateTransition(userStatus, req.UserStatus); err != nil {
			errorJSON(c, http.StatusBadRequest, "invalid_state_transition", err.Error())
			return
		}
		userStatus = req.UserStatus
	}

	access, refresh, err := h.jwtSvc.GenerateTokenPair(ctx, userID, userStatus)
	if err != nil {
		errorJSON(c, http.StatusInternalServerError, "token_error", "Failed to generate tokens")
		return
	}

	expiresAt := time.Now().
		Add(time.Duration(h.cfg.JWTExpiryMinutes) * time.Minute).
		UTC().
		Format(time.RFC3339)

	c.JSON(http.StatusOK, model.AuthCallbackResponse{
		AccessToken:  access,
		RefreshToken: refresh,
		ExpiresAt:    expiresAt,
		UserID:       userID,
		UserStatus:   userStatus,
		NextScreen:   nextScreenForStatus(userStatus),
	})
}
