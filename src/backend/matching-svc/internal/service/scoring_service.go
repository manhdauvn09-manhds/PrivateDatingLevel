package service

import (
	"context"
	"database/sql"
	"fmt"
	"log"

	"github.com/privatedating/matching-svc/internal/model"
)

// ScoringService computes and persists compatibility scores between users.
type ScoringService struct {
	db *sql.DB
}

// NewScoringService returns a new ScoringService backed by the given DB.
func NewScoringService(db *sql.DB) *ScoringService {
	return &ScoringService{db: db}
}

// ComputeScore calculates a compatibility score in the range [0, 100].
//
// Breakdown:
//   - Shared interests:   count * 10, capped at 50 points
//   - Age compatibility:  matching age buckets → +20 points
//   - Goal compatibility: same relationship goal → +20 points
//   - Values overlap:     at least one shared value → +10 points
func (s *ScoringService) ComputeScore(input model.ScoreInput) int {
	score := 0

	// --- Shared interests (max 50) ---
	sharedCount := countSharedInts(input.UserInterests, input.CandUserInterests)
	interestScore := sharedCount * 10
	if interestScore > 50 {
		interestScore = 50
	}
	score += interestScore

	// --- Age compatibility (+20) ---
	if input.UserAgeBucket != "" && input.UserAgeBucket == input.CandAgeBucket {
		score += 20
	}

	// --- Goal compatibility (+20) ---
	if input.UserGoal != "" && input.UserGoal == input.CandGoal {
		score += 20
	}

	// --- Values overlap (+10) ---
	if countSharedStrings(input.UserValues, input.CandValues) > 0 {
		score += 10
	}

	// Clamp to [0, 100].
	if score > 100 {
		score = 100
	}
	if score < 0 {
		score = 0
	}
	return score
}

// ScoreAsFloat returns the normalized score as a float64 in [0.0, 1.0], which
// is the format stored in the match_scores table.
func (s *ScoringService) ScoreAsFloat(input model.ScoreInput) float64 {
	return float64(s.ComputeScore(input)) / 100.0
}

// ComputeScoresForUser fetches all eligible candidates and upserts their
// compatibility scores into match_scores for the given user.
// This is called on demand (RefreshSuggestions) and can also be run as a
// background job.
func (s *ScoringService) ComputeScoresForUser(ctx context.Context, userID string) error {
	// Load the requesting user's profile data.
	profile, err := s.loadUserProfile(ctx, userID)
	if err != nil {
		return fmt.Errorf("load user profile %s: %w", userID, err)
	}

	// Fetch candidate users: active, not in vacation mode, not already blocked,
	// not the user themselves.
	rows, err := s.db.QueryContext(ctx, `
		SELECT u.user_id, u.goal, u.age_bucket,
		       GROUP_CONCAT(DISTINCT ui.interest_id ORDER BY ui.interest_id) AS interests,
		       GROUP_CONCAT(DISTINCT uv.value_key ORDER BY uv.value_key) AS values_
		FROM users u
		LEFT JOIN user_interests ui ON ui.user_id = u.user_id
		LEFT JOIN user_values    uv ON uv.user_id = u.user_id
		WHERE u.user_id != ?
		  AND u.status = 'active'
		  AND u.vacation_mode = 0
		  AND u.user_id NOT IN (
		        SELECT blocked_id FROM blocks WHERE blocker_id = ?
		        UNION
		        SELECT blocker_id FROM blocks WHERE blocked_id = ?
		  )
		GROUP BY u.user_id, u.goal, u.age_bucket
		LIMIT 500`, userID, userID, userID)
	if err != nil {
		return fmt.Errorf("query candidates: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var candID, candGoal, candAgeBucket string
		var interestCSV, valuesCSV sql.NullString
		if err := rows.Scan(&candID, &candGoal, &candAgeBucket, &interestCSV, &valuesCSV); err != nil {
			log.Printf("warn: scan candidate row: %v", err)
			continue
		}

		input := model.ScoreInput{
			UserInterests:     profile.Interests,
			UserAgeBucket:     profile.AgeBucket,
			UserGoal:          profile.Goal,
			UserValues:        profile.Values,
			CandUserInterests: parseIntCSV(interestCSV.String),
			CandAgeBucket:     candAgeBucket,
			CandGoal:          candGoal,
			CandValues:        parseStringCSV(valuesCSV.String),
		}
		scoreFloat := s.ScoreAsFloat(input)

		// Upsert into match_scores (expires in 7 days).
		_, err = s.db.ExecContext(ctx, `
			INSERT INTO match_scores (user_id, candidate_id, score, algorithm_version, generated_at, expires_at)
			VALUES (?, ?, ?, 'v1', NOW(), DATE_ADD(NOW(), INTERVAL 7 DAY))
			ON DUPLICATE KEY UPDATE score = VALUES(score), generated_at = NOW(), expires_at = VALUES(expires_at)`,
			userID, candID, scoreFloat)
		if err != nil {
			log.Printf("warn: upsert match_score %s→%s: %v", userID, candID, err)
		}
	}
	return rows.Err()
}

// loadUserProfile fetches interests, age_bucket, goal, and values for a user.
func (s *ScoringService) loadUserProfile(ctx context.Context, userID string) (*userProfile, error) {
	var p userProfile
	err := s.db.QueryRowContext(ctx,
		`SELECT IFNULL(goal,''), IFNULL(age_bucket,'') FROM users WHERE user_id = ?`, userID).
		Scan(&p.Goal, &p.AgeBucket)
	if err != nil {
		return nil, err
	}

	// Interests
	rows, err := s.db.QueryContext(ctx,
		`SELECT interest_id FROM user_interests WHERE user_id = ?`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id int
		if err := rows.Scan(&id); err == nil {
			p.Interests = append(p.Interests, id)
		}
	}

	// Values
	vrows, err := s.db.QueryContext(ctx,
		`SELECT value_key FROM user_values WHERE user_id = ?`, userID)
	if err != nil {
		return nil, err
	}
	defer vrows.Close()
	for vrows.Next() {
		var v string
		if err := vrows.Scan(&v); err == nil {
			p.Values = append(p.Values, v)
		}
	}
	return &p, nil
}

type userProfile struct {
	Interests []int
	AgeBucket string
	Goal      string
	Values    []string
}

// parseIntCSV splits a comma-separated integer string into a slice.
func parseIntCSV(csv string) []int {
	if csv == "" {
		return nil
	}
	var result []int
	for _, s := range splitCSV(csv) {
		var n int
		if _, err := fmt.Sscanf(s, "%d", &n); err == nil {
			result = append(result, n)
		}
	}
	return result
}

// parseStringCSV splits a comma-separated string into a slice.
func parseStringCSV(csv string) []string {
	if csv == "" {
		return nil
	}
	return splitCSV(csv)
}

func splitCSV(s string) []string {
	if s == "" {
		return nil
	}
	var result []string
	start := 0
	for i := 0; i < len(s); i++ {
		if s[i] == ',' {
			if i > start {
				result = append(result, s[start:i])
			}
			start = i + 1
		}
	}
	if start < len(s) {
		result = append(result, s[start:])
	}
	return result
}

// countSharedInts counts elements present in both slices.
func countSharedInts(a, b []int) int {
	set := make(map[int]struct{}, len(a))
	for _, v := range a {
		set[v] = struct{}{}
	}
	count := 0
	for _, v := range b {
		if _, ok := set[v]; ok {
			count++
		}
	}
	return count
}

// countSharedStrings counts elements present in both string slices.
func countSharedStrings(a, b []string) int {
	set := make(map[string]struct{}, len(a))
	for _, v := range a {
		set[v] = struct{}{}
	}
	count := 0
	for _, v := range b {
		if _, ok := set[v]; ok {
			count++
		}
	}
	return count
}
