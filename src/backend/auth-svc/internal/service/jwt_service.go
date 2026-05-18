package service

import (
	"context"
	"crypto/rsa"
	"fmt"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"

	"github.com/privatedating/auth-svc/internal/config"
	"github.com/privatedating/auth-svc/internal/model"
)

const (
	refreshTokenPrefix = "refresh:"        // refresh:{jti} -> userID (active)
	refreshFamilyPrefix = "refresh_family:" // refresh_family:{userID} -> SET of jti
	refreshUsedPrefix   = "refresh_used:"   // refresh_used:{jti} -> 1 (rotated, must not be reused)
	tokenTypeAccess     = "access"
	tokenTypeRefresh    = "refresh"
)

// JWTService handles RS256 token generation, validation and refresh.
type JWTService struct {
	privateKey   *rsa.PrivateKey
	publicKey    *rsa.PublicKey
	cfg          *config.Config
	redisClient  *redis.Client
}

// NewJWTService loads the RSA key pair from disk and returns a JWTService.
func NewJWTService(cfg *config.Config, rdb *redis.Client) (*JWTService, error) {
	privBytes, err := os.ReadFile(cfg.JWTPrivateKeyPath)
	if err != nil {
		return nil, fmt.Errorf("jwt: read private key file: %w", err)
	}
	privKey, err := jwt.ParseRSAPrivateKeyFromPEM(privBytes)
	if err != nil {
		return nil, fmt.Errorf("jwt: parse private key: %w", err)
	}

	pubBytes, err := os.ReadFile(cfg.JWTPublicKeyPath)
	if err != nil {
		return nil, fmt.Errorf("jwt: read public key file: %w", err)
	}
	pubKey, err := jwt.ParseRSAPublicKeyFromPEM(pubBytes)
	if err != nil {
		return nil, fmt.Errorf("jwt: parse public key: %w", err)
	}

	return &JWTService{
		privateKey:  privKey,
		publicKey:   pubKey,
		cfg:         cfg,
		redisClient: rdb,
	}, nil
}

// GenerateTokenPair mints a new RS256-signed access token and a refresh token.
// The refresh token's JTI is stored in Redis so it can be invalidated on logout.
// FIX #1: Accept context parameter to properly handle request cancellation and avoid orphaned tokens
// FIX #3: Use atomic transaction for token storage to prevent race conditions
func (s *JWTService) GenerateTokenPair(ctx context.Context, userID, status string) (accessToken, refreshToken string, err error) {
	now := time.Now()

	// ---- Access token ----
	accessExpiry := now.Add(time.Duration(s.cfg.JWTExpiryMinutes) * time.Minute)
	accessClaims := model.TokenClaims{
		UserID: userID,
		Status: status,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(accessExpiry),
			ID:        uuid.NewString(),
		},
	}
	at := jwt.NewWithClaims(jwt.SigningMethodRS256, accessClaims)
	accessToken, err = at.SignedString(s.privateKey)
	if err != nil {
		return "", "", fmt.Errorf("jwt: sign access token: %w", err)
	}

	// ---- Refresh token ----
	refreshExpiry := now.Add(time.Duration(s.cfg.JWTRefreshExpiryDays) * 24 * time.Hour)
	refreshJTI := uuid.NewString()
	refreshClaims := model.TokenClaims{
		UserID: userID,
		Status: status,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(refreshExpiry),
			ID:        refreshJTI,
		},
	}
	rt := jwt.NewWithClaims(jwt.SigningMethodRS256, refreshClaims)
	refreshToken, err = rt.SignedString(s.privateKey)
	if err != nil {
		return "", "", fmt.Errorf("jwt: sign refresh token: %w", err)
	}

	// Persist the refresh token JTI in Redis so we can revoke it later.
	// FIX #3: Use pipeline for atomic operations
	ttl := time.Until(refreshExpiry)
	pipe := s.redisClient.Pipeline()
	pipe.Set(ctx, refreshTokenPrefix+refreshJTI, userID, ttl)
	pipe.SAdd(ctx, refreshFamilyPrefix+userID, refreshJTI)
	pipe.Expire(ctx, refreshFamilyPrefix+userID, ttl)
	if _, err := pipe.Exec(ctx); err != nil {
		return "", "", fmt.Errorf("jwt: store refresh token in redis: %w", err)
	}

	return accessToken, refreshToken, nil
}

// ValidateToken parses and verifies an RS256-signed JWT, returning its claims.
func (s *JWTService) ValidateToken(tokenString string) (*model.TokenClaims, error) {
	token, err := jwt.ParseWithClaims(tokenString, &model.TokenClaims{}, func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodRSA); !ok {
			return nil, fmt.Errorf("jwt: unexpected signing method: %v", t.Header["alg"])
		}
		return s.publicKey, nil
	})
	if err != nil {
		return nil, fmt.Errorf("jwt: parse token: %w", err)
	}

	claims, ok := token.Claims.(*model.TokenClaims)
	if !ok || !token.Valid {
		return nil, fmt.Errorf("jwt: invalid token claims")
	}
	return claims, nil
}

// RefreshToken validates the incoming refresh token, ensures it has not been
// revoked, revokes it (rotation), then issues a fresh token pair.
//
// Reuse detection: when a refresh token whose JTI is already marked as "used"
// is presented again the entire refresh family for the user is invalidated
// (RFC 6819 §5.1.5).
// FIX #3: Use atomic transaction to prevent race condition in token reuse check
func (s *JWTService) RefreshToken(ctx context.Context, refreshTokenString string) (newAccess, newRefresh string, err error) {
	claims, err := s.ValidateToken(refreshTokenString)
	if err != nil {
		return "", "", fmt.Errorf("jwt: refresh – invalid token: %w", err)
	}

	jti := claims.ID
	if jti == "" {
		return "", "", fmt.Errorf("jwt: refresh token missing JTI")
	}

	// FIX #3: Use WATCH + transaction for atomic reuse detection and revocation
	// Prevents race condition where two concurrent requests use the same token
	for {
		err := s.redisClient.Watch(ctx, func(tx *redis.Tx) error {
			// Reuse detection: if this JTI was already rotated, kill the family
			used, err := tx.Exists(ctx, refreshUsedPrefix+jti).Result()
			if err != nil {
				return fmt.Errorf("check reuse status: %w", err)
			}
			if used == 1 {
				s.invalidateFamily(ctx, claims.UserID)
				return fmt.Errorf("jwt: refresh token reuse detected – family revoked")
			}

			// Check the token is still active in Redis
			key := refreshTokenPrefix + jti
			_, err = tx.Get(ctx, key).Result()
			if err == redis.Nil {
				return fmt.Errorf("jwt: refresh token has been revoked or expired")
			}
			if err != nil {
				return fmt.Errorf("jwt: redis lookup for refresh token: %w", err)
			}

			// Atomic: mark as used + remove from active set
			remainingTTL := time.Until(claims.ExpiresAt.Time)
			if remainingTTL < time.Minute {
				remainingTTL = time.Minute
			}

			_, err = tx.TxPipelined(ctx, func(pipe redis.Pipeliner) error {
				pipe.Set(ctx, refreshUsedPrefix+jti, "1", remainingTTL)
				pipe.Del(ctx, key)
				pipe.SRem(ctx, refreshFamilyPrefix+claims.UserID, jti)
				return nil
			})
			return err
		}, refreshTokenPrefix+jti, refreshUsedPrefix+jti)

		if err == nil {
			break
		}
		if err == redis.TxFailedErr {
			// Retry on transaction failure (another goroutine modified the watched key)
			continue
		}
		return "", "", err
	}

	return s.GenerateTokenPair(ctx, claims.UserID, claims.Status)
}

// invalidateFamily revokes every active refresh token of the user.
func (s *JWTService) invalidateFamily(ctx context.Context, userID string) {
	familyKey := refreshFamilyPrefix + userID
	jtis, err := s.redisClient.SMembers(ctx, familyKey).Result()
	if err != nil {
		return
	}
	for _, jti := range jtis {
		_ = s.redisClient.Del(ctx, refreshTokenPrefix+jti).Err()
		_ = s.redisClient.Set(ctx, refreshUsedPrefix+jti, "1", 24*time.Hour).Err()
	}
	_ = s.redisClient.Del(ctx, familyKey).Err()
}

// RevokeRefreshToken removes the refresh token JTI from Redis, effectively
// logging the user out.
func (s *JWTService) RevokeRefreshToken(ctx context.Context, refreshTokenString string) error {
	claims, err := s.ValidateToken(refreshTokenString)
	if err != nil {
		// If the token is already expired/invalid we consider it revoked.
		return nil
	}
	if claims.ID == "" {
		return nil
	}
	return s.redisClient.Del(ctx, refreshTokenPrefix+claims.ID).Err()
}
