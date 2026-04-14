package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/privatedating/auth-svc/internal/model"
	"github.com/privatedating/auth-svc/internal/service"
)

const ContextKeyUserID = "user_id"
const ContextKeyUserStatus = "user_status"

// RequireAuth returns a Gin middleware that validates the RS256 Bearer token
// present in the Authorization header. On success it sets user_id and
// user_status in the Gin context so downstream handlers can use them.
func RequireAuth(jwtSvc *service.JWTService) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, model.ErrorResponse{
				Error:   "missing_token",
				Message: "Authorization header is required",
			})
			return
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, model.ErrorResponse{
				Error:   "invalid_token_format",
				Message: "Authorization header must be in 'Bearer <token>' format",
			})
			return
		}

		tokenString := parts[1]
		claims, err := jwtSvc.ValidateToken(tokenString)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, model.ErrorResponse{
				Error:   "invalid_token",
				Message: "Token is invalid or has expired",
			})
			return
		}

		c.Set(ContextKeyUserID, claims.UserID)
		c.Set(ContextKeyUserStatus, claims.Status)
		c.Next()
	}
}
