package model

import "time"

// Interest represents a shared interest between users.
type Interest struct {
	InterestID   int    `json:"interest_id"`
	InterestName string `json:"interest_name"`
}

// MatchScore represents a precomputed compatibility score between two users.
type MatchScore struct {
	ScoreID          string    `json:"score_id"`
	UserID           string    `json:"user_id"`
	CandidateID      string    `json:"candidate_id"`
	Score            float64   `json:"score"` // 0.0 - 1.0, stored as decimal
	AlgorithmVersion string    `json:"algorithm_version"`
	IsDismissed      bool      `json:"is_dismissed"`
	GeneratedAt      time.Time `json:"generated_at"`
	ExpiresAt        time.Time `json:"expires_at"`
}

// SuggestionCard is the public-facing representation of a match suggestion.
type SuggestionCard struct {
	PseudoID           string     `json:"pseudo_id"`
	Nickname           string     `json:"nickname"`
	CompatibilityScore int        `json:"compatibility_score"` // 0-100
	SharedInterests    []Interest `json:"shared_interests"`
	AvatarURL          string     `json:"avatar_url,omitempty"`
	AgeBucket          string     `json:"age_bucket"`
	Goal               string     `json:"goal"`
}

// SuggestionsResponse wraps a list of suggestion cards with metadata.
type SuggestionsResponse struct {
	Suggestions []SuggestionCard `json:"suggestions"`
	TotalCount  int              `json:"total_count"`
}

// FilterRequest contains optional parameters for filtering suggestions.
type FilterRequest struct {
	LookingForGender string `json:"looking_for_gender"`
	AgeMin           string `json:"age_min"`
	AgeMax           string `json:"age_max"`
	Interests        []int  `json:"interests"`
	Limit            int    `json:"limit"`
	Offset           int    `json:"offset"`
}

// InteractionRequest is the body for like/skip/dismiss endpoints.
type InteractionRequest struct {
	ToUserID string `json:"to_user_id" validate:"required"`
}

// ScoreInput holds raw profile data used to compute a compatibility score.
type ScoreInput struct {
	UserInterests  []int
	CandUserInterests []int
	UserAgeBucket  string
	CandAgeBucket  string
	UserGoal       string
	CandGoal       string
	UserValues     []string
	CandValues     []string
}
