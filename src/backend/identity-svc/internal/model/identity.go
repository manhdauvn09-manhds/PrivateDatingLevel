package model

import "time"

// VerificationStatus enumerates the allowed values for IdentityRecord.VerificationStatus.
const (
	StatusPending     = "pending"
	StatusVerified    = "verified"
	StatusFailed      = "failed"
	StatusDeactivated = "deactivated"
	StatusSuspended   = "suspended"
)

// MaritalStatus enumerates the allowed values for IdentityRecord.MaritalStatus.
const (
	MaritalNotMarried = "not_married"
	MaritalMarried    = "married"
	MaritalUnknown    = "unknown"
)

// AgeBucket enumerates the discrete age ranges stored in the system.
const (
	AgeBucket18_24 = "18-24"
	AgeBucket25_30 = "25-30"
	AgeBucket31_35 = "31-35"
	AgeBucket36_40 = "36-40"
	AgeBucket41_45 = "41-45"
	AgeBucket46    = "46+"
)

// GenderSource indicates whether the gender was derived from HR data or self-reported.
const (
	GenderSourceHR   = "hr"
	GenderSourceSelf = "self"
)

// IdentityRecord is the canonical identity record stored in identity_zone.
type IdentityRecord struct {
	ID                    string    `json:"id"`
	EmailFingerprint      string    `json:"email_fingerprint"`
	UserPseudoID          string    `json:"user_pseudo_id"`
	VerificationStatus    string    `json:"verification_status"`
	MaritalStatus         string    `json:"marital_status"`
	AgeBucket             string    `json:"age_bucket"`
	GenderFromHR          string    `json:"gender_from_hr"`
	GenderSource          string    `json:"gender_source"`
	LastVerifiedAt        time.Time `json:"last_verified_at"`
	NextVerificationDueAt time.Time `json:"next_verification_due_at"`
	IsActive              bool      `json:"is_active"`
}

// VerifyRequest is the payload a user submits when requesting verification.
type VerifyRequest struct {
	UserID        string `json:"user_id"`
	AgeBucket     string `json:"age_bucket"`
	Gender        string `json:"gender"`
	MaritalStatus string `json:"marital_status"`
}

// VerificationStatusResponse is the response returned by GET /status and POST /verify.
type VerificationStatusResponse struct {
	Status                string    `json:"status"`
	LastVerifiedAt        time.Time `json:"last_verified_at"`
	NextVerificationDueAt time.Time `json:"next_verification_due_at"`
	Message               string    `json:"message"`
}

// AuditLog records a change to an IdentityRecord's verification status.
type AuditLog struct {
	ID               string    `json:"id"`
	IdentityRecordID string    `json:"identity_record_id"`
	EventType        string    `json:"event_type"`
	OldStatus        string    `json:"old_status"`
	NewStatus        string    `json:"new_status"`
	TriggeredBy      string    `json:"triggered_by"`
	CreatedAt        time.Time `json:"created_at"`
}

// ValidAgeBuckets lists all accepted age bucket values.
var ValidAgeBuckets = map[string]bool{
	AgeBucket18_24: true,
	AgeBucket25_30: true,
	AgeBucket31_35: true,
	AgeBucket36_40: true,
	AgeBucket41_45: true,
	AgeBucket46:    true,
}

// ValidMaritalStatuses lists all accepted marital status values.
var ValidMaritalStatuses = map[string]bool{
	MaritalNotMarried: true,
	MaritalMarried:    true,
	MaritalUnknown:    true,
}
