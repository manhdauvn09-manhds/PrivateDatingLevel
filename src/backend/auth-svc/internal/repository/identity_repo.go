package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// IdentityRecord mirrors a row in identity_zone.identity_records.
//
// ID is a string (CHAR(36) UUID) — was int64 in an early draft, which broke
// every re-login: row exists with a UUID id, but Scan(&rec.ID, ...) into an
// *int64 fails type conversion and the handler returns 500 "Failed to look
// up identity record" forever after the first signup.
type IdentityRecord struct {
	ID                    string
	EmailFingerprint      string
	UserPseudoID          string
	VerificationStatus    string
	LastVerifiedAt        *time.Time
	NextVerificationDueAt *time.Time
	IsActive              bool
	CreatedAt             time.Time
	UpdatedAt             time.Time
}

// IdentityRepository handles all database operations for the identity_zone schema.
type IdentityRepository struct {
	db *sql.DB
}

// NewIdentityRepository creates a new IdentityRepository backed by db.
func NewIdentityRepository(db *sql.DB) *IdentityRepository {
	return &IdentityRepository{db: db}
}

// FindByEmailFingerprint retrieves an identity record by its hashed email fingerprint.
// It returns (nil, nil) when no matching row exists.
func (r *IdentityRepository) FindByEmailFingerprint(ctx context.Context, fingerprint string) (*IdentityRecord, error) {
	const query = `
		SELECT id, email_fingerprint, user_pseudo_id, verification_status,
		       last_verified_at, next_verification_due_at, is_active,
		       created_at, updated_at
		FROM identity_zone.identity_records
		WHERE email_fingerprint = ?
		LIMIT 1`

	row := r.db.QueryRowContext(ctx, query, fingerprint)

	rec := &IdentityRecord{}
	err := row.Scan(
		&rec.ID,
		&rec.EmailFingerprint,
		&rec.UserPseudoID,
		&rec.VerificationStatus,
		&rec.LastVerifiedAt,
		&rec.NextVerificationDueAt,
		&rec.IsActive,
		&rec.CreatedAt,
		&rec.UpdatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("identity_repo: FindByEmailFingerprint: %w", err)
	}
	return rec, nil
}

// CreateIdentityRecord inserts a new row into identity_zone.identity_records.
//
// The schema originally assumed HR back-fill for age_bucket; under Gmail-only
// signup we don't have that, so the migration drops NOT NULL on age_bucket
// (and the schema files declare it nullable going forward). We do populate
// last_verified_at and next_verification_due_at here — NOW() for verified,
// NOW()+180d for the reverify cycle — so the columns stay NOT NULL and the
// reverification logic continues to function.
func (r *IdentityRepository) CreateIdentityRecord(ctx context.Context, rec *IdentityRecord) error {
	const query = `
		INSERT INTO identity_zone.identity_records
		    (email_fingerprint, user_pseudo_id, verification_status,
		     last_verified_at, next_verification_due_at,
		     is_active, created_at, updated_at)
		VALUES (?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL 180 DAY), ?, NOW(), NOW())`

	_, err := r.db.ExecContext(ctx, query,
		rec.EmailFingerprint,
		rec.UserPseudoID,
		rec.VerificationStatus,
		rec.IsActive,
	)
	if err != nil {
		return fmt.Errorf("identity_repo: CreateIdentityRecord: %w", err)
	}
	return nil
}

// DeleteByUserPseudoID removes an identity record by its user_pseudo_id.
// P0-#1: used as a compensating action when the paired dating_zone user insert
// fails, so first-time signup stays atomic across the two schemas. Without it an
// orphaned identity_records row (PII fingerprint with no matching user) is left
// behind and the next login for that email keeps returning the dead record.
func (r *IdentityRepository) DeleteByUserPseudoID(ctx context.Context, userPseudoID string) error {
	const query = `DELETE FROM identity_zone.identity_records WHERE user_pseudo_id = ?`
	if _, err := r.db.ExecContext(ctx, query, userPseudoID); err != nil {
		return fmt.Errorf("identity_repo: DeleteByUserPseudoID: %w", err)
	}
	return nil
}

// UpdateVerificationStatus updates the verification_status column for the
// identity record identified by id.
func (r *IdentityRepository) UpdateVerificationStatus(ctx context.Context, id string, status string) error {
	const query = `
		UPDATE identity_zone.identity_records
		SET verification_status = ?, updated_at = NOW()
		WHERE id = ?`

	result, err := r.db.ExecContext(ctx, query, status, id)
	if err != nil {
		return fmt.Errorf("identity_repo: UpdateVerificationStatus: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("identity_repo: UpdateVerificationStatus rows affected: %w", err)
	}
	if n == 0 {
		return fmt.Errorf("identity_repo: UpdateVerificationStatus: record %s not found", id)
	}
	return nil
}

// GetUserPseudoID returns the user_pseudo_id associated with the given email fingerprint.
// It returns ("", nil) when no matching row exists.
func (r *IdentityRepository) GetUserPseudoID(ctx context.Context, fingerprint string) (string, error) {
	const query = `
		SELECT user_pseudo_id
		FROM identity_zone.identity_records
		WHERE email_fingerprint = ?
		LIMIT 1`

	var pseudoID string
	err := r.db.QueryRowContext(ctx, query, fingerprint).Scan(&pseudoID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("identity_repo: GetUserPseudoID: %w", err)
	}
	return pseudoID, nil
}
