package model

import "github.com/golang-jwt/jwt/v5"

// AuthCallbackRequest is the JSON body for POST /api/v1/auth/callback.
type AuthCallbackRequest struct {
	AuthCode     string `json:"auth_code"     binding:"required"`
	CodeVerifier string `json:"code_verifier" binding:"required"`
	RedirectURI  string `json:"redirect_uri"`
}

// AuthCallbackResponse is the JSON response for a successful auth callback.
type AuthCallbackResponse struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresAt    string `json:"expires_at"`
	UserID       string `json:"user_id"`
	UserStatus   string `json:"user_status"`
	NextScreen   string `json:"next_screen"`
}

// RefreshTokenRequest is the JSON body for POST /api/v1/auth/refresh.
type RefreshTokenRequest struct {
	RefreshToken string `json:"refresh_token" binding:"required"`
}

// TokenClaims represents the custom JWT claims used by the service.
type TokenClaims struct {
	UserID string `json:"user_id"`
	Status string `json:"status"`
	jwt.RegisteredClaims
}

// ErrorResponse is the standard JSON error envelope returned by all handlers.
type ErrorResponse struct {
	Error   string `json:"error"`
	Message string `json:"message"`
}

// MeResponse is returned by GET /api/v1/auth/me.
type MeResponse struct {
	UserID string `json:"user_id"`
	Status string `json:"status"`
}
