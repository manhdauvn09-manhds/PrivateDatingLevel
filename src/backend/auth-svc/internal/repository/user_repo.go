package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// UserRepository handles all database operations for the dating_zone schema.
type UserRepository struct {
	db *sql.DB
}

// NewUserRepository creates a new UserRepository backed by db.
func NewUserRepository(db *sql.DB) *UserRepository {
	return &UserRepository{db: db}
}

// CreateUser inserts a new row into dating_zone.users with the given status.
func (r *UserRepository) CreateUser(ctx context.Context, userID, status string) error {
	const query = `
		INSERT INTO dating_zone.users (user_id, status, created_at)
		VALUES (?, ?, NOW())`

	_, err := r.db.ExecContext(ctx, query, userID, status)
	if err != nil {
		return fmt.Errorf("user_repo: CreateUser: %w", err)
	}
	return nil
}

// GetUserStatus returns the status column for the user with the given userID.
// It returns ("", nil) when no matching row exists.
func (r *UserRepository) GetUserStatus(ctx context.Context, userID string) (string, error) {
	const query = `
		SELECT status
		FROM dating_zone.users
		WHERE user_id = ?
		LIMIT 1`

	var status string
	err := r.db.QueryRowContext(ctx, query, userID).Scan(&status)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("user_repo: GetUserStatus: %w", err)
	}
	return status, nil
}

// UpdateLastSeen bumps the last_seen_at timestamp for the given user.
func (r *UserRepository) UpdateLastSeen(ctx context.Context, userID string) error {
	const query = `
		UPDATE dating_zone.users
		SET last_seen_at = NOW()
		WHERE user_id = ?`

	result, err := r.db.ExecContext(ctx, query, userID)
	if err != nil {
		return fmt.Errorf("user_repo: UpdateLastSeen: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("user_repo: UpdateLastSeen rows affected: %w", err)
	}
	if n == 0 {
		return fmt.Errorf("user_repo: UpdateLastSeen: user %q not found", userID)
	}
	return nil
}
