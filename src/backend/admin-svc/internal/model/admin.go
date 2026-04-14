package model

import "time"

// Report mirrors the schema.reports table.
type Report struct {
	ReportID    string    `json:"report_id"`
	ReporterID  string    `json:"reporter_id"`
	ReportedID  string    `json:"reported_id"`
	RoomID      string    `json:"room_id,omitempty"`
	MessageID   string    `json:"message_id,omitempty"`
	ReportType  string    `json:"report_type"` // maps to schema column: reason
	Description string    `json:"description"`
	Status      string    `json:"status"` // pending|under_review|resolved|dismissed
	ReviewedBy  string    `json:"reviewed_by,omitempty"`
	AdminNotes  string    `json:"admin_notes,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
	ReviewedAt  *time.Time `json:"reviewed_at,omitempty"`
}

// CreateReportRequest is the body for POST /api/v1/reports.
type CreateReportRequest struct {
	ReportedID  string `json:"reported_id"`
	RoomID      string `json:"room_id"`
	MessageID   string `json:"message_id"`
	ReportType  string `json:"report_type"` // maps to schema column: reason
	Description string `json:"description"`
}

// AdminAction is the body for POST /api/v1/admin/actions.
type AdminAction struct {
	ActionType string `json:"action_type"` // warn|suspend|deactivate
	TargetID   string `json:"target_id"`
	Reason     string `json:"reason"`
	Duration   int    `json:"duration_days"` // for suspend only
}

// ReportListResponse wraps a paginated list of reports.
type ReportListResponse struct {
	Reports []Report `json:"reports"`
	Total   int      `json:"total"`
	Page    int      `json:"page"`
}
