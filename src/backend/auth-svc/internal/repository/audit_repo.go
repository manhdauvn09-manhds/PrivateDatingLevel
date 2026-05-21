package repository

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/google/uuid"
)

// Issue #14: Audit logging for critical auth actions

// AuditRepository handles audit log persistence
type AuditRepository struct {
	db *sql.DB
}

// NewAuditRepository creates a new audit repository
func NewAuditRepository(db *sql.DB) *AuditRepository {
	return &AuditRepository{db: db}
}

// LogAuthAction logs an authentication action to the audit trail
func (r *AuditRepository) LogAuthAction(ctx context.Context, userID, action, ipHash string) error {
	const q = `
		INSERT INTO auth_audit_logs (id, user_id, action, ip_hash, created_at)
		VALUES (?, ?, ?, ?, ?)`

	id := uuid.NewString()
	_, err := r.db.ExecContext(ctx, q, id, userID, action, ipHash, time.Now().UTC())
	if err != nil {
		return fmt.Errorf("audit_repo.LogAuthAction: %w", err)
	}
	return nil
}
