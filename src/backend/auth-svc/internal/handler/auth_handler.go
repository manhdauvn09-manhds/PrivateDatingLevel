package handler

import (
	"context"
	"crypto/sha256"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/privatedating/auth-svc/internal/config"
	"github.com/privatedating/auth-svc/internal/middleware"
	"github.com/privatedating/auth-svc/internal/model"
	"github.com/privatedating/auth-svc/internal/repository"
	"github.com/privatedating/auth-svc/internal/service"
)

// AuthHandler holds all dependencies needed by the auth route handlers.
type AuthHandler struct {
	cfg          *config.Config
	oidcSvc      *service.OIDCService
	jwtSvc       *service.JWTService
	identityRepo *repository.IdentityRepository
	userRepo     *repository.UserRepository
	auditRepo    *repository.AuditRepository // Issue #14: Add audit logging
}

// NewAuthHandler constructs an AuthHandler with all required dependencies.
func NewAuthHandler(
	cfg *config.Config,
	oidcSvc *service.OIDCService,
	jwtSvc *service.JWTService,
	identityRepo *repository.IdentityRepository,
	userRepo *repository.UserRepository,
	auditRepo *repository.AuditRepository, // Issue #14: Add audit repo
) *AuthHandler {
	return &AuthHandler{
		cfg:          cfg,
		oidcSvc:      oidcSvc,
		jwtSvc:       jwtSvc,
		identityRepo: identityRepo,
		userRepo:     userRepo,
		auditRepo:    auditRepo, // Issue #14
	}
}

// hashIP hashes an IP address for privacy-preserving audit logging
// Issue #14: Hash IP to avoid storing raw IPs in audit logs
func hashIP(ip string) string {
	h := sha256.Sum256([]byte(ip))
	return fmt.Sprintf("%x", h)[:16] // Use first 16 chars of hex
}

// nextScreenForStatus maps a user status to the frontend route the client
// should navigate to after a successful authentication. Paths MUST match the
// Next.js app router layout in src/web/src/app/* — earlier the routes were
// out of date (/profile/step1 vs the real /profile/setup/1, etc) which would
// silently 404 any client trusting next_screen.
func nextScreenForStatus(status string) string {
	switch status {
	case "new":
		return "/profile/setup/1"
	case "verified":
		return "/home"
	case "pending":
		// PHASE-21: Gmail-only sign-up no longer flips through "pending",
		// but keep a defensive mapping for legacy records.
		return "/verification"
	case "deactivated":
		return "/account/deactivated"
	default:
		return "/home"
	}
}

// errorJSON is a convenience helper that writes a JSON error response.
// PHASE-21: also stderr-logs 4xx/5xx so operators can correlate gin's access
// line (which only carries status + path) with the actual failure reason.
// We deliberately log `message` — it can contain raw error context from
// downstream calls (DB driver, Google's token endpoint). Sensitive values
// like passwords/JWTs never reach this path so leaking them isn't a risk.
func errorJSON(c *gin.Context, statusCode int, errCode, message string) {
	if statusCode >= 400 {
		log.Printf("auth-svc error: status=%d code=%q msg=%q path=%s",
			statusCode, errCode, message, c.Request.URL.Path)
	}
	c.JSON(statusCode, model.ErrorResponse{
		Error:   errCode,
		Message: message,
	})
}

// Callback handles POST /api/v1/auth/callback.
//
// Flow:
//  1. Bind + validate request body.
//  2. Exchange auth code + PKCE verifier for SSO tokens.
//  3. Fetch user info from SSO.
//  4. Derive a stable email fingerprint (HMAC-SHA256 with pepper).
//  5. Look up or create the identity_record row.
//  6. Look up or create the dating_zone user row.
//  7. Mint a JWT pair.
//  8. Return AuthCallbackResponse with next_screen.
func (h *AuthHandler) Callback(c *gin.Context) {
	var req model.AuthCallbackRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		errorJSON(c, http.StatusBadRequest, "invalid_request", err.Error())
		return
	}

	ctx := c.Request.Context()

	// Exchange PKCE code for SSO tokens.
	oidcTokens, err := h.oidcSvc.ExchangeCodeForToken(ctx, req.AuthCode, req.CodeVerifier, req.RedirectURI)
	if err != nil {
		errorJSON(c, http.StatusUnauthorized, "sso_exchange_failed", fmt.Sprintf("SSO token exchange failed: %s", err.Error()))
		return
	}

	// Get the authenticated user's profile.
	userInfo, err := h.oidcSvc.GetUserInfo(ctx, oidcTokens.AccessToken)
	if err != nil {
		errorJSON(c, http.StatusUnauthorized, "sso_userinfo_failed", fmt.Sprintf("Failed to retrieve user info from SSO: %s", err.Error()))
		return
	}

	// PHASE-19-sec7: validate email format before fingerprinting — never pollute
	// the identity table with a "fingerprint" derived from garbage IdP responses.
	if !service.IsValidEmail(userInfo.Email) {
		errorJSON(c, http.StatusBadRequest, "invalid_email", "SSO returned an invalid email")
		return
	}
	// Derive a privacy-preserving fingerprint from the email.
	fingerprint := service.GenerateEmailFingerprint(userInfo.Email, h.cfg.ServerPepper)

	// Look up or create the identity record.
	identityRec, err := h.identityRepo.FindByEmailFingerprint(ctx, fingerprint)
	if err != nil {
		errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to look up identity record")
		return
	}

	var userID string
	var userStatus string

	if identityRec == nil {
		// First-time login: create identity + user records.
		userID = uuid.NewString()

		// PHASE-21: Gmail-only sign-up. No HR-approval step — anyone with a
		// Google account verified by the IdP is considered "verified" at the
		// identity layer. The dating_zone user.status still tracks profile
		// completion ("new" -> profile wizard -> "verified" once filled),
		// which is the only gate users actually see.
		newRec := &repository.IdentityRecord{
			EmailFingerprint:   fingerprint,
			UserPseudoID:       userID,
			VerificationStatus: "verified",
			IsActive:           true,
		}
		if err := h.identityRepo.CreateIdentityRecord(ctx, newRec); err != nil {
			errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to create identity record")
			return
		}

		userStatus = "new"
		if err := h.userRepo.CreateUser(ctx, userID, userStatus); err != nil {
			// P0-#1: compensating delete keeps signup atomic across identity_zone
			// and dating_zone. Otherwise the identity_records row is orphaned.
			_ = h.identityRepo.DeleteByUserPseudoID(ctx, userID)
			errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to create user record")
			return
		}
	} else {
		// Returning user.
		if !identityRec.IsActive {
			errorJSON(c, http.StatusForbidden, "account_deactivated", "This account has been deactivated")
			return
		}
		userID = identityRec.UserPseudoID

		// Retrieve the current status from the dating zone.
		userStatus, err = h.userRepo.GetUserStatus(ctx, userID)
		if err != nil {
			errorJSON(c, http.StatusInternalServerError, "db_error", "Failed to retrieve user status")
			return
		}
		if userStatus == "" {
			userStatus = "new"
		}

		// P0-#2: enforce account bans at login. Admin moderation sets
		// dating_zone.users.status; identity_records.is_active is NOT synced
		// cross-zone (zone isolation), so the status column is the operative gate.
		// Without this a deactivated/suspended user can still mint tokens.
		if userStatus == "deactivated" || userStatus == "suspended" {
			errorJSON(c, http.StatusForbidden, "account_disabled", "This account has been disabled")
			return
		}

		// Bump last-seen timestamp asynchronously – we don't want it to delay
		// the response even if it fails.
		// FIX #4: Use request context with timeout instead of unbounded goroutine
		go func() {
			// Create a child context with timeout to prevent goroutine leak
			bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = h.userRepo.UpdateLastSeen(bgCtx, userID)
		}()
	}

	// Generate a JWT pair.
	// FIX #1: Pass context to GenerateTokenPair for proper request lifecycle management
	accessToken, refreshToken, err := h.jwtSvc.GenerateTokenPair(ctx, userID, userStatus)
	if err != nil {
		errorJSON(c, http.StatusInternalServerError, "token_error", "Failed to generate tokens")
		return
	}

	// FIX #8: Extract expiry from JWT claims instead of recalculating
	// This prevents TTL mismatch if config changes mid-deployment
	accessClaims, _ := h.jwtSvc.ValidateToken(accessToken)
	expiresAt := accessClaims.ExpiresAt.Time.UTC().Format(time.RFC3339)

	// Issue #14: Log auth action asynchronously (non-blocking)
	go func() {
		ipHash := hashIP(c.ClientIP())
		_ = h.auditRepo.LogAuthAction(context.Background(), userID, "token_generated", ipHash)
	}()

	c.JSON(http.StatusOK, model.AuthCallbackResponse{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		ExpiresAt:    expiresAt,
		UserID:       userID,
		UserStatus:   userStatus,
		NextScreen:   nextScreenForStatus(userStatus),
	})
}

// Refresh handles POST /api/v1/auth/refresh.
func (h *AuthHandler) Refresh(c *gin.Context) {
	var req model.RefreshTokenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		errorJSON(c, http.StatusBadRequest, "invalid_request", err.Error())
		return
	}

	ctx := c.Request.Context()

	newAccess, newRefresh, err := h.jwtSvc.RefreshToken(ctx, req.RefreshToken)
	if err != nil {
		errorJSON(c, http.StatusUnauthorized, "refresh_failed", fmt.Sprintf("Token refresh failed: %s", err.Error()))
		return
	}

	// FIX #8: Extract expiry from JWT claims instead of recalculating
	accessClaims, _ := h.jwtSvc.ValidateToken(newAccess)
	expiresAt := accessClaims.ExpiresAt.Time.UTC().Format(time.RFC3339)

	// Issue #14: Log token refresh action asynchronously
	go func() {
		ipHash := hashIP(c.ClientIP())
		userID := accessClaims.Subject
		_ = h.auditRepo.LogAuthAction(context.Background(), userID, "token_refreshed", ipHash)
	}()

	c.JSON(http.StatusOK, gin.H{
		"access_token":  newAccess,
		"refresh_token": newRefresh,
		"expires_at":    expiresAt,
	})
}

// Logout handles POST /api/v1/auth/logout.
func (h *AuthHandler) Logout(c *gin.Context) {
	var req model.RefreshTokenRequest
	// refresh_token is optional on logout; just try to revoke it if present.
	_ = c.ShouldBindJSON(&req)

	if req.RefreshToken != "" {
		ctx := c.Request.Context()
		if err := h.jwtSvc.RevokeRefreshToken(ctx, req.RefreshToken); err != nil {
			// Log but don't fail – the client is logging out regardless.
			_ = err
		}
	}

	c.JSON(http.StatusOK, gin.H{"message": "Logged out successfully"})
}

// Me handles GET /api/v1/auth/me and requires the RequireAuth middleware.
func (h *AuthHandler) Me(c *gin.Context) {
	userID, _ := c.Get(middleware.ContextKeyUserID)
	userStatus, _ := c.Get(middleware.ContextKeyUserStatus)

	c.JSON(http.StatusOK, model.MeResponse{
		UserID: fmt.Sprintf("%v", userID),
		Status: fmt.Sprintf("%v", userStatus),
	})
}

// Health handles GET /health.
func (h *AuthHandler) Health(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":  "ok",
		"service": "auth-svc",
		"time":    time.Now().UTC().Format(time.RFC3339),
	})
}
