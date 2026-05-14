package service

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/privatedating/auth-svc/internal/config"
)

// OIDCTokenResponse holds the raw token response from the SSO token endpoint.
type OIDCTokenResponse struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int    `json:"expires_in"`
	RefreshToken string `json:"refresh_token"`
	IDToken      string `json:"id_token"`
}

// OIDCUserInfo holds the normalized user information returned by the SSO
// userinfo endpoint.
type OIDCUserInfo struct {
	Sub   string `json:"sub"`
	Email string `json:"email"`
	Name  string `json:"name"`
}

// OIDCService encapsulates all interaction with the company SSO provider.
type OIDCService struct {
	cfg        *config.Config
	httpClient *http.Client
}

// NewOIDCService constructs an OIDCService using the provided configuration.
func NewOIDCService(cfg *config.Config) *OIDCService {
	return &OIDCService{
		cfg: cfg,
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
	}
}

// ExchangeCodeForToken calls the SSO token endpoint performing a PKCE exchange.
// The supplied redirectURI must be in the configured allowlist.
func (s *OIDCService) ExchangeCodeForToken(ctx context.Context, authCode, codeVerifier, redirectURI string) (*OIDCTokenResponse, error) {
	tokenEndpoint := s.cfg.OIDCIssuer + "/oauth2/token"

	if redirectURI == "" {
		redirectURI = s.cfg.OIDCRedirectURI
	}
	if !s.cfg.IsAllowedRedirectURI(redirectURI) {
		return nil, fmt.Errorf("oidc: redirect_uri %q not in allowlist", redirectURI)
	}

	formData := url.Values{
		"grant_type":    {"authorization_code"},
		"code":          {authCode},
		"redirect_uri":  {redirectURI},
		"client_id":     {s.cfg.OIDCClientID},
		"client_secret": {s.cfg.OIDCClientSecret},
		"code_verifier": {codeVerifier},
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, tokenEndpoint,
		strings.NewReader(formData.Encode()))
	if err != nil {
		return nil, fmt.Errorf("oidc: build token request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("oidc: token request failed: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("oidc: read token response body: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("oidc: token endpoint returned status %d: %s", resp.StatusCode, string(body))
	}

	var tokenResp OIDCTokenResponse
	if err := json.Unmarshal(body, &tokenResp); err != nil {
		return nil, fmt.Errorf("oidc: decode token response: %w", err)
	}
	return &tokenResp, nil
}

// GetUserInfo retrieves the authenticated user's profile from the SSO userinfo
// endpoint using the provided SSO access token.
func (s *OIDCService) GetUserInfo(ctx context.Context, accessToken string) (*OIDCUserInfo, error) {
	userInfoEndpoint := s.cfg.OIDCIssuer + "/oauth2/userinfo"

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, userInfoEndpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("oidc: build userinfo request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("oidc: userinfo request failed: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("oidc: read userinfo response body: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("oidc: userinfo endpoint returned status %d: %s", resp.StatusCode, string(body))
	}

	var info OIDCUserInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, fmt.Errorf("oidc: decode userinfo response: %w", err)
	}
	if info.Email == "" {
		return nil, fmt.Errorf("oidc: userinfo response missing email claim")
	}
	return &info, nil
}

// PHASE-19-sec7: minimal email format validator. Caller MUST check IsValidEmail
// before invoking GenerateEmailFingerprint so we never derive a "fingerprint"
// for garbage input (which would silently pollute the identity table).
var emailRe = regexp.MustCompile(`^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$`)

func IsValidEmail(s string) bool {
	s = strings.TrimSpace(s)
	if len(s) == 0 || len(s) > 254 {
		return false
	}
	return emailRe.MatchString(s)
}

// GenerateEmailFingerprint produces an HMAC-SHA256 hex digest of the email
// address using the server pepper. The output is a stable, irreversible
// identifier that never stores the raw email.
func GenerateEmailFingerprint(email, pepper string) string {
	mac := hmac.New(sha256.New, []byte(pepper))
	mac.Write([]byte(strings.ToLower(strings.TrimSpace(email))))
	return hex.EncodeToString(mac.Sum(nil))
}
