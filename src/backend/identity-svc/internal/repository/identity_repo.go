package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/privatedating/identity-svc/internal/model"
)

// ErrNotFound is returned when a requested record does not exist.
var ErrNotFound = errors.New("record not found")

// IdentityRepo defines the data-access interface for identity records.
type IdentityRepo interface {
	GetByUserID(ctx context.Context, userID string) (*model.IdentityRecord, error)
	UpdateVerificationStatus(ctx context.Context, userID, status string) error
	InsertAuditLog(ctx context.Context, identityRecordID, eventType, oldStatus, newStatus, triggeredBy string) error
	CheckNeedsReverification(ctx context.Context, userID string) (bool, error)
	UpsertIdentityRecord(ctx context.Context, rec *model.IdentityRecord) error
}

// mysqlIdentityRepo is the MySQL-backed implementation of IdentityRepo.
type mysqlIdentityRepo struct {
	db *sql.DB
}

// NewIdentityRepo creates a new MySQL-backed IdentityRepo.
func NewIdentityRepo(db *sql.DB) IdentityRepo {
	return &mysqlIdentityRepo{db: db}
}

// GetByUserID retrieves an identity record by the application user pseudo-ID.
func (r *mysqlIdentityRepo) GetByUserID(ctx context.Context, userID string) (*model.IdentityRecord, error) {
	const q = `
		SELECT
			id, email_fingerprint, user_pseudo_id,
			verification_status, marital_status, age_bucket,
			gender_from_hr, gender_source,
			last_verified_at, next_verification_due_at, is_active
		FROM identity_records
		WHERE user_pseudo_id = ?
		LIMIT 1`

	row := r.db.QueryRowContext(ctx, q, userID)

	var rec model.IdentityRecord
	var lastVerified, nextDue sql.NullTime
	var isActive int
	var ageBucket sql.NullString // Issue #16: Handle nullable age_bucket

	err := row.Scan(
		&rec.ID,
		&rec.EmailFingerprint,
		&rec.UserPseudoID,
		&rec.VerificationStatus,
		&rec.MaritalStatus,
		&ageBucket, // Issue #16: Scan into NullString
		&rec.GenderFromHR,
		&rec.GenderSource,
		&lastVerified,
		&nextDue,
		&isActive,
	)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("identity_repo.GetByUserID: %w", err)
	}

	// Issue #16: Handle nullable age_bucket
	if ageBucket.Valid {
		rec.AgeBucket = ageBucket.String
	}
	if lastVerified.Valid {
		rec.LastVerifiedAt = lastVerified.Time
	}
	if nextDue.Valid {
		rec.NextVerificationDueAt = nextDue.Time
	}
	rec.IsActive = isActive == 1

	return &rec, nil
}

// UpdateVerificationStatus updates the verification status and
// sets last_verified_at / next_verification_due_at accordingly.
// A verified identity is re-checked every 180 days.
func (r *mysqlIdentityRepo) UpdateVerificationStatus(ctx context.Context, userID, status string) error {
	now := time.Now().UTC()
	nextDue := now.AddDate(0, 0, 180) // 180-day reverification cycle

	const q = `
		UPDATE identity_records
		SET    verification_status      = ?,
		       last_verified_at         = ?,
		       next_verification_due_at = ?,
		       updated_at               = ?
		WHERE  user_pseudo_id = ?`

	res, err := r.db.ExecContext(ctx, q, status, now, nextDue, now, userID)
	if err != nil {
		return fmt.Errorf("identity_repo.UpdateVerificationStatus: %w", err)
	}

	rows, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("identity_repo.UpdateVerificationStatus rows: %w", err)
	}
	if rows == 0 {
		return ErrNotFound
	}

	return nil
}

// InsertAuditLog inserts a new row into the identity_audit_logs table.
func (r *mysqlIdentityRepo) InsertAuditLog(
	ctx context.Context,
	identityRecordID, eventType, oldStatus, newStatus, triggeredBy string,
) error {
	const q = `
		INSERT INTO identity_audit_logs
			(id, identity_record_id, event_type, old_status, new_status, triggered_by, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)`

	id := uuid.New().String()
	_, err := r.db.ExecContext(ctx, q, id, identityRecordID, eventType, oldStatus, newStatus, triggeredBy, time.Now().UTC())
	if err != nil {
		return fmt.Errorf("identity_repo.InsertAuditLog: %w", err)
	}

	return nil
}

// CheckNeedsReverification returns true when the user's next_verification_due_at
// is in the past (i.e. the record has expired) or no record exists yet.
func (r *mysqlIdentityRepo) CheckNeedsReverification(ctx context.Context, userID string) (bool, error) {
	const q = `
		SELECT next_verification_due_at
		FROM   identity_records
		WHERE  user_pseudo_id = ?
		LIMIT  1`

	var nextDue sql.NullTime
	err := r.db.QueryRowContext(ctx, q, userID).Scan(&nextDue)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			// No record yet — verification is definitely needed.
			return true, nil
		}
		return false, fmt.Errorf("identity_repo.CheckNeedsReverification: %w", err)
	}

	if !nextDue.Valid {
		return true, nil
	}

	return time.Now().UTC().After(nextDue.Time), nil
}

// UpsertIdentityRecord inserts a new identity record or updates it if one already
// exists for the same user_pseudo_id.
func (r *mysqlIdentityRepo) UpsertIdentityRecord(ctx context.Context, rec *model.IdentityRecord) error {
	const q = `
		INSERT INTO identity_records
			(id, email_fingerprint, user_pseudo_id, verification_status,
			 marital_status, age_bucket, gender_from_hr, gender_source,
			 last_verified_at, next_verification_due_at, is_active,
			 created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON DUPLICATE KEY UPDATE
			verification_status      = VALUES(verification_status),
			marital_status           = VALUES(marital_status),
			age_bucket               = VALUES(age_bucket),
			gender_from_hr           = VALUES(gender_from_hr),
			gender_source            = VALUES(gender_source),
			last_verified_at         = VALUES(last_verified_at),
			next_verification_due_at = VALUES(next_verification_due_at),
			is_active                = VALUES(is_active),
			updated_at               = VALUES(updated_at)`

	now := time.Now().UTC()
	isActive := 0
	if rec.IsActive {
		isActive = 1
	}

	_, err := r.db.ExecContext(ctx, q,
		rec.ID,
		rec.EmailFingerprint,
		rec.UserPseudoID,
		rec.VerificationStatus,
		rec.MaritalStatus,
		rec.AgeBucket,
		rec.GenderFromHR,
		rec.GenderSource,
		rec.LastVerifiedAt,
		rec.NextVerificationDueAt,
		isActive,
		now,
		now,
	)
	if err != nil {
		return fmt.Errorf("identity_repo.UpsertIdentityRecord: %w", err)
	}

	return nil
}
