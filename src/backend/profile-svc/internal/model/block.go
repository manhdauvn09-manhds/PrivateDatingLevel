package model

import "time"

// BlockedUser is the projection returned by GET /api/v1/profile/blocks — one
// row per user the caller has blocked, joined with users so the FE can render
// nickname + avatar without a second round-trip.
type BlockedUser struct {
	ID         string    `json:"id"`          // pseudo_id of the blocked user
	Nickname   string    `json:"nickname"`    // empty when the user row is gone (deactivated)
	AvatarType string    `json:"avatar_type"` // 'preset' | 'upload'
	AvatarKey  string    `json:"avatar_key"`  // raw key — BFF can pre-sign for MinIO
	BlockedAt  time.Time `json:"blocked_at"`
}

// BlockListResponse wraps the list with a total for FE pagination later. We
// don't paginate yet (most users block 0-10 people) but the contract is in
// place so adding ?page=X is non-breaking.
type BlockListResponse struct {
	Data  []BlockedUser `json:"data"`
	Total int           `json:"total"`
}

// CreateBlockRequest is the JSON body for POST /api/v1/profile/blocks.
// `source` is optional and defaults to "manual" — the report flow sends
// "post_report" so admins can later see how many blocks were chained off
// reports vs cold blocks.
type CreateBlockRequest struct {
	UserID string `json:"userId"`
	Source string `json:"source,omitempty"`
}

// DeleteBlockRequest is the JSON body for DELETE /api/v1/profile/blocks.
// When `All` is true, every block created by the caller is cleared in one
// shot (used by the "Xoá toàn bộ" button). Otherwise UserID is required.
type DeleteBlockRequest struct {
	UserID string `json:"userId,omitempty"`
	All    bool   `json:"all,omitempty"`
}
