package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/privatedating/profile-svc/internal/model"
)

// BlockRepository owns the dating_zone.blocks table.
//
// The matching-svc already filters scoring queries by `blocks` (see
// scoring_service.go), so we only need to handle the write side + listing.
// Block rows are keyed on (blocker_id, blocked_id) with a unique constraint,
// so creating an existing pair is a no-op.
type BlockRepository struct {
	db *sql.DB
}

// NewBlockRepository creates a new BlockRepository backed by db.
func NewBlockRepository(db *sql.DB) *BlockRepository {
	return &BlockRepository{db: db}
}

// Create inserts a block from blockerID to blockedID with the given source.
// Returns nil for an existing pair (ON DUPLICATE KEY UPDATE no-op) so the
// caller doesn't have to special-case re-blocks.
//
// `source` must be one of: 'manual', 'post_report', 'admin' (matching the
// dating_zone.blocks.source ENUM).
func (r *BlockRepository) Create(ctx context.Context, blockerID, blockedID, source string) error {
	if blockerID == blockedID {
		return errors.New("cannot block self")
	}
	// ON DUPLICATE KEY UPDATE updates the existing row's source (admin override
	// takes precedence over manual when re-applied) without raising 1062.
	const q = `
		INSERT INTO blocks (blocker_id, blocked_id, source)
		VALUES (?, ?, ?)
		ON DUPLICATE KEY UPDATE source = VALUES(source)`
	if _, err := r.db.ExecContext(ctx, q, blockerID, blockedID, source); err != nil {
		return fmt.Errorf("block_repo.Create: %w", err)
	}
	return nil
}

// Delete removes a single block pair. Returns nil even if no row matched —
// idempotent "unblock" so the client doesn't need to know the previous state.
func (r *BlockRepository) Delete(ctx context.Context, blockerID, blockedID string) error {
	const q = `DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?`
	if _, err := r.db.ExecContext(ctx, q, blockerID, blockedID); err != nil {
		return fmt.Errorf("block_repo.Delete: %w", err)
	}
	return nil
}

// DeleteAll removes every block created by blockerID and returns how many rows
// were affected. Used by the "Clear all" action in Settings → Block List.
func (r *BlockRepository) DeleteAll(ctx context.Context, blockerID string) (int64, error) {
	const q = `DELETE FROM blocks WHERE blocker_id = ?`
	res, err := r.db.ExecContext(ctx, q, blockerID)
	if err != nil {
		return 0, fmt.Errorf("block_repo.DeleteAll: %w", err)
	}
	n, err := res.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("block_repo.DeleteAll rows: %w", err)
	}
	return n, nil
}

// List returns every user the caller has blocked, joined with users for the
// display fields the FE needs (nickname + avatar). We pull avatar_type and
// avatar_key separately so the FE/BFF can build a pre-signed URL later
// (avatars live in MinIO; this service doesn't sign URLs itself).
func (r *BlockRepository) List(ctx context.Context, blockerID string) ([]model.BlockedUser, error) {
	const q = `
		SELECT
			b.blocked_id,
			COALESCE(u.nickname, '')        AS nickname,
			COALESCE(u.avatar_type, 'preset') AS avatar_type,
			COALESCE(u.avatar_key,  '')       AS avatar_key,
			b.created_at
		FROM blocks AS b
		LEFT JOIN users AS u ON u.user_id = b.blocked_id
		WHERE b.blocker_id = ?
		ORDER BY b.created_at DESC`
	rows, err := r.db.QueryContext(ctx, q, blockerID)
	if err != nil {
		return nil, fmt.Errorf("block_repo.List: %w", err)
	}
	defer rows.Close()

	out := make([]model.BlockedUser, 0)
	for rows.Next() {
		var bu model.BlockedUser
		if err := rows.Scan(&bu.ID, &bu.Nickname, &bu.AvatarType, &bu.AvatarKey, &bu.BlockedAt); err != nil {
			return nil, fmt.Errorf("block_repo.List scan: %w", err)
		}
		out = append(out, bu)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("block_repo.List rows: %w", err)
	}
	return out, nil
}

// IsBlocked checks if targetUserID has blocked requestingUserID.
// Returns true if a block exists, false otherwise.
func (r *BlockRepository) IsBlocked(ctx context.Context, targetUserID, requestingUserID string) (bool, error) {
	const q = `SELECT COUNT(*) FROM blocks WHERE blocker_id = ? AND blocked_id = ?`
	var count int
	if err := r.db.QueryRowContext(ctx, q, targetUserID, requestingUserID).Scan(&count); err != nil {
		return false, fmt.Errorf("block_repo.IsBlocked: %w", err)
	}
	return count > 0, nil
}
