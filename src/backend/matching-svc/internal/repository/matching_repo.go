package repository

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/privatedating/matching-svc/internal/model"
)

// MatchingRepository handles all database operations for match scores and feedback.
type MatchingRepository struct {
	db *sql.DB
}

// NewMatchingRepository returns a new MatchingRepository backed by db.
func NewMatchingRepository(db *sql.DB) *MatchingRepository {
	return &MatchingRepository{db: db}
}

// GetSuggestions returns paginated suggestion cards for userID, applying the
// given filter. It also returns the total count of matching rows.
func (r *MatchingRepository) GetSuggestions(
	ctx context.Context,
	userID string,
	filter model.FilterRequest,
) ([]model.SuggestionCard, int, error) {

	limit := filter.Limit
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	offset := filter.Offset
	if offset < 0 {
		offset = 0
	}

	// Count query mirrors the data query but without LIMIT/OFFSET.
	countQuery := `
		SELECT COUNT(*)
		FROM match_scores ms
		JOIN users u ON ms.candidate_id = u.user_id
		WHERE ms.user_id = ?
		  AND ms.is_dismissed = 0
		  AND ms.expires_at > NOW()
		  AND u.status = 'active'
		  AND u.vacation_mode = 0
		  AND ms.candidate_id NOT IN (
		    SELECT CASE WHEN fr.sender_id = ? THEN fr.receiver_id ELSE fr.sender_id END
		    FROM friend_requests fr
		    WHERE (fr.sender_id = ? OR fr.receiver_id = ?)
		    AND fr.status IN ('pending', 'accepted')
		  )`

	var totalCount int
	err := r.db.QueryRowContext(ctx, countQuery,
		userID, userID, userID, userID,
	).Scan(&totalCount)
	if err != nil {
		return nil, 0, fmt.Errorf("count suggestions: %w", err)
	}

	if totalCount == 0 {
		return []model.SuggestionCard{}, 0, nil
	}

	dataQuery := `
		SELECT ms.candidate_id AS pseudo_id,
		       u.nickname,
		       COALESCE(u.avatar_key, '') AS avatar_key,
		       u.age_bucket,
		       u.goal,
		       ROUND(ms.score * 100) AS compatibility_score
		FROM match_scores ms
		JOIN users u ON ms.candidate_id = u.user_id
		WHERE ms.user_id = ?
		  AND ms.is_dismissed = 0
		  AND ms.expires_at > NOW()
		  AND u.status = 'active'
		  AND u.vacation_mode = 0
		  AND ms.candidate_id NOT IN (
		    SELECT CASE WHEN fr.sender_id = ? THEN fr.receiver_id ELSE fr.sender_id END
		    FROM friend_requests fr
		    WHERE (fr.sender_id = ? OR fr.receiver_id = ?)
		    AND fr.status IN ('pending', 'accepted')
		  )
		ORDER BY ms.score DESC
		LIMIT ? OFFSET ?`

	rows, err := r.db.QueryContext(ctx, dataQuery,
		userID, userID, userID, userID,
		limit, offset,
	)
	if err != nil {
		return nil, 0, fmt.Errorf("query suggestions: %w", err)
	}
	defer rows.Close()

	var cards []model.SuggestionCard
	for rows.Next() {
		var c model.SuggestionCard
		var avatarKey string
		if err := rows.Scan(
			&c.PseudoID,
			&c.Nickname,
			&avatarKey,
			&c.AgeBucket,
			&c.Goal,
			&c.CompatibilityScore,
		); err != nil {
			return nil, 0, fmt.Errorf("scan suggestion row: %w", err)
		}
		// Shared interests are loaded in a second pass to keep the main query fast.
		c.SharedInterests = r.loadSharedInterests(ctx, userID, c.PseudoID)
		c.AvatarURL = avatarKey // callers may resolve this to a full URL
		cards = append(cards, c)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate suggestion rows: %w", err)
	}

	return cards, totalCount, nil
}

// loadSharedInterests fetches interests shared between userID and candidateID.
// Errors are silently ignored so a failed interest lookup does not abort the
// entire suggestions response.
func (r *MatchingRepository) loadSharedInterests(
	ctx context.Context,
	userID, candidateID string,
) []model.Interest {
	q := `
		SELECT i.interest_id, i.interest_name
		FROM user_interests ui
		JOIN interests i ON ui.interest_id = i.interest_id
		WHERE ui.user_id = ?
		  AND ui.interest_id IN (
		    SELECT interest_id FROM user_interests WHERE user_id = ?
		  )
		LIMIT 10`

	rows, err := r.db.QueryContext(ctx, q, userID, candidateID)
	if err != nil {
		return []model.Interest{}
	}
	defer rows.Close()

	var interests []model.Interest
	for rows.Next() {
		var interest model.Interest
		if err := rows.Scan(&interest.InterestID, &interest.InterestName); err != nil {
			continue
		}
		interests = append(interests, interest)
	}
	if interests == nil {
		return []model.Interest{}
	}
	return interests
}

// SaveMatchFeedback persists a feedback record (like, skip, dismiss, etc.).
func (r *MatchingRepository) SaveMatchFeedback(
	ctx context.Context,
	userID, candidateID, feedbackType string,
) error {
	q := `
		INSERT INTO match_feedback (feedback_id, user_id, candidate_id, feedback_type, created_at)
		VALUES (?, ?, ?, ?, NOW())
		ON DUPLICATE KEY UPDATE feedback_type = VALUES(feedback_type), created_at = NOW()`

	feedbackID := uuid.New().String()
	_, err := r.db.ExecContext(ctx, q, feedbackID, userID, candidateID, feedbackType)
	if err != nil {
		return fmt.Errorf("save match feedback: %w", err)
	}
	return nil
}

// DismissSuggestion marks a candidate as dismissed in the match_scores table
// so the user will not see the suggestion again.
func (r *MatchingRepository) DismissSuggestion(
	ctx context.Context,
	userID, candidateID string,
) error {
	q := `
		UPDATE match_scores
		SET is_dismissed = 1
		WHERE user_id = ? AND candidate_id = ?`

	_, err := r.db.ExecContext(ctx, q, userID, candidateID)
	if err != nil {
		return fmt.Errorf("dismiss suggestion: %w", err)
	}
	return nil
}

// GetMatchScore retrieves the current score record for a specific pair.
func (r *MatchingRepository) GetMatchScore(
	ctx context.Context,
	userID, candidateID string,
) (*model.MatchScore, error) {
	q := `
		SELECT score_id, user_id, candidate_id, score, IFNULL(algorithm_version,'v1'),
		       is_dismissed, generated_at, expires_at
		FROM match_scores
		WHERE user_id = ? AND candidate_id = ?`

	row := r.db.QueryRowContext(ctx, q, userID, candidateID)

	var ms model.MatchScore
	var isDismissed int
	err := row.Scan(
		&ms.ScoreID,
		&ms.UserID,
		&ms.CandidateID,
		&ms.Score,
		&ms.AlgorithmVersion,
		&isDismissed,
		&ms.GeneratedAt,
		&ms.ExpiresAt,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get match score: %w", err)
	}
	ms.IsDismissed = isDismissed == 1
	return &ms, nil
}

// UpsertMatchScore inserts or updates a MatchScore record.
func (r *MatchingRepository) UpsertMatchScore(
	ctx context.Context,
	score model.MatchScore,
) error {
	if score.ScoreID == "" {
		score.ScoreID = uuid.New().String()
	}
	if score.AlgorithmVersion == "" {
		score.AlgorithmVersion = "v1"
	}
	if score.ExpiresAt.IsZero() {
		score.ExpiresAt = time.Now().UTC().Add(7 * 24 * time.Hour)
	}

	q := `
		INSERT INTO match_scores
		    (score_id, user_id, candidate_id, score, algorithm_version, is_dismissed, generated_at, expires_at)
		VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)
		ON DUPLICATE KEY UPDATE
		    score             = VALUES(score),
		    algorithm_version = VALUES(algorithm_version),
		    is_dismissed      = VALUES(is_dismissed),
		    generated_at      = NOW(),
		    expires_at        = VALUES(expires_at)`

	isDismissed := 0
	if score.IsDismissed {
		isDismissed = 1
	}

	_, err := r.db.ExecContext(ctx, q,
		score.ScoreID,
		score.UserID,
		score.CandidateID,
		score.Score,
		score.AlgorithmVersion,
		isDismissed,
		score.ExpiresAt,
	)
	if err != nil {
		return fmt.Errorf("upsert match score: %w", err)
	}
	return nil
}
