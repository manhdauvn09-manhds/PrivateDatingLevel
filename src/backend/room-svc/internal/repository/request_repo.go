package repository

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/privatedating/room-svc/internal/model"
)

type RequestRepository struct {
	db *sql.DB
}

func NewRequestRepository(db *sql.DB) *RequestRepository {
	return &RequestRepository{db: db}
}

func (r *RequestRepository) CreateRequest(ctx context.Context, senderID, receiverID, intro string) (*model.FriendRequest, error) {
	// Issue #9: Use transaction with SELECT FOR UPDATE to prevent race condition
	// where concurrent requests from A→B and B→A both succeed, creating duplicates
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback()

	// Check weekly limit (15 per 7 days)
	var weeklyCount int
	err = tx.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM friend_requests WHERE sender_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
		senderID).Scan(&weeklyCount)
	if err != nil {
		return nil, fmt.Errorf("check limit: %w", err)
	}
	if weeklyCount >= 15 {
		return nil, fmt.Errorf("weekly_limit_reached")
	}

	// Issue #9: Check existing request with lock (SELECT FOR UPDATE)
	// This prevents concurrent requests from both succeeding
	var existing int
	err = tx.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM friend_requests
		WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
		AND status IN ('pending','accepted') FOR UPDATE`,
		senderID, receiverID, receiverID, senderID).Scan(&existing)
	if err != nil {
		return nil, fmt.Errorf("check existing: %w", err)
	}
	if existing > 0 {
		return nil, fmt.Errorf("request_exists")
	}

	// P0-#4: refuse if either party has blocked the other. Otherwise the sender
	// gets a false "success" while the receiver (who blocked them) never sees the
	// request — and a user who blocked someone could still message-request them.
	var blocked int
	err = tx.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM blocks
		WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`,
		senderID, receiverID, receiverID, senderID).Scan(&blocked)
	if err != nil {
		return nil, fmt.Errorf("check block: %w", err)
	}
	if blocked > 0 {
		return nil, fmt.Errorf("blocked")
	}

	// Check active friends count for sender
	var activeFriends int
	err = tx.QueryRowContext(ctx,
		`SELECT active_friends_count FROM users WHERE user_id = ? FOR UPDATE`, senderID).Scan(&activeFriends)
	if err != nil {
		return nil, fmt.Errorf("check active friends: %w", err)
	}
	if activeFriends >= 5 {
		return nil, fmt.Errorf("max_active_friends")
	}

	reqID := uuid.NewString()
	expiresAt := time.Now().AddDate(0, 0, 7)
	_, err = tx.ExecContext(ctx,
		`INSERT INTO friend_requests (request_id, sender_id, receiver_id, intro_message, status, expires_at)
		VALUES (?, ?, ?, ?, 'pending', ?)`,
		reqID, senderID, receiverID, intro, expiresAt)
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	// Commit transaction atomically
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit tx: %w", err)
	}

	return &model.FriendRequest{
		RequestID:    reqID,
		SenderID:     senderID,
		ReceiverID:   receiverID,
		IntroMessage: intro,
		Status:       "pending",
		CreatedAt:    time.Now(),
		ExpiresAt:    expiresAt,
	}, nil
}

func (r *RequestRepository) GetIncomingRequests(ctx context.Context, userID string) ([]model.FriendRequest, error) {
	q := `SELECT fr.request_id, fr.sender_id, fr.receiver_id, IFNULL(fr.intro_message,''),
		fr.status, fr.created_at, fr.expires_at,
		u.nickname, IFNULL(u.avatar_key,'')
		FROM friend_requests fr
		JOIN users u ON fr.sender_id = u.user_id
		WHERE fr.receiver_id = ? AND fr.status = 'pending' AND fr.expires_at > NOW()
		ORDER BY fr.created_at DESC`
	rows, err := r.db.QueryContext(ctx, q, userID)
	if err != nil {
		return nil, fmt.Errorf("get incoming: %w", err)
	}
	defer rows.Close()
	var list []model.FriendRequest
	for rows.Next() {
		var fr model.FriendRequest
		if err := rows.Scan(&fr.RequestID, &fr.SenderID, &fr.ReceiverID, &fr.IntroMessage,
			&fr.Status, &fr.CreatedAt, &fr.ExpiresAt,
			&fr.SenderNickname, &fr.SenderAvatarKey); err != nil {
			return nil, fmt.Errorf("scan incoming request: %w", err)
		}
		list = append(list, fr)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("get incoming rows error: %w", err)
	}
	return list, nil
}

func (r *RequestRepository) GetSentRequests(ctx context.Context, userID string) ([]model.FriendRequest, error) {
	q := `SELECT fr.request_id, fr.sender_id, fr.receiver_id, IFNULL(fr.intro_message,''),
		fr.status, fr.created_at, fr.expires_at,
		u.nickname, IFNULL(u.avatar_key,'')
		FROM friend_requests fr
		JOIN users u ON fr.receiver_id = u.user_id
		WHERE fr.sender_id = ? AND fr.status IN ('pending','accepted','declined')
		ORDER BY fr.created_at DESC LIMIT 50`
	rows, err := r.db.QueryContext(ctx, q, userID)
	if err != nil {
		return nil, fmt.Errorf("get sent: %w", err)
	}
	defer rows.Close()
	var list []model.FriendRequest
	for rows.Next() {
		var fr model.FriendRequest
		if err := rows.Scan(&fr.RequestID, &fr.SenderID, &fr.ReceiverID, &fr.IntroMessage,
			&fr.Status, &fr.CreatedAt, &fr.ExpiresAt,
			&fr.ReceiverNickname, &fr.SenderAvatarKey); err != nil {
			return nil, fmt.Errorf("scan sent request: %w", err)
		}
		list = append(list, fr)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("get sent rows error: %w", err)
	}
	return list, nil
}

func (r *RequestRepository) AcceptRequest(ctx context.Context, requestID, userID string) (*model.FriendRoom, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	// Verify request exists and belongs to this user
	var senderID, receiverID string
	var status string
	err = tx.QueryRowContext(ctx,
		`SELECT sender_id, receiver_id, status FROM friend_requests WHERE request_id = ? FOR UPDATE`,
		requestID).Scan(&senderID, &receiverID, &status)
	if err == sql.ErrNoRows {
		return nil, fmt.Errorf("request_not_found")
	}
	if err != nil {
		return nil, err
	}
	if receiverID != userID {
		return nil, fmt.Errorf("not_authorized")
	}
	if status != "pending" {
		return nil, fmt.Errorf("request_not_pending")
	}

	// Update request status
	if _, err := tx.ExecContext(ctx, `UPDATE friend_requests SET status = 'accepted', updated_at = NOW() WHERE request_id = ?`, requestID); err != nil {
		return nil, err
	}

	// Create friend room (store smaller UUID first for deduplication)
	userA, userB := senderID, receiverID
	if userA > userB {
		userA, userB = userB, userA
	}
	roomID := uuid.NewString()
	now := time.Now()
	levelEligibleAt := now.AddDate(0, 0, 7) // Level 1: 7 days minimum

	_, err = tx.ExecContext(ctx,
		`INSERT INTO friend_rooms (room_id, user_a_id, user_b_id, request_id, current_level, status, level_started_at, level_eligible_at)
		VALUES (?, ?, ?, ?, 1, 'active', ?, ?)`,
		roomID, userA, userB, requestID, now, levelEligibleAt)
	if err != nil {
		return nil, fmt.Errorf("create room: %w", err)
	}

	// Insert level history
	_, _ = tx.ExecContext(ctx,
		`INSERT INTO level_history (history_id, room_id, level, started_at, outcome) VALUES (?, ?, 1, ?, 'active')`,
		uuid.NewString(), roomID, now)

	// Increment active_friends_count for both users
	_, _ = tx.ExecContext(ctx, `UPDATE users SET active_friends_count = active_friends_count + 1 WHERE user_id IN (?, ?)`, senderID, receiverID)

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return &model.FriendRoom{
		RoomID:          roomID,
		UserAID:         userA,
		UserBID:         userB,
		CurrentLevel:    1,
		Status:          "active",
		LevelStartedAt:  now,
		LevelEligibleAt: levelEligibleAt,
		CreatedAt:       now,
	}, nil
}

func (r *RequestRepository) DeclineRequest(ctx context.Context, requestID, userID string) error {
	result, err := r.db.ExecContext(ctx,
		`UPDATE friend_requests SET status = 'declined', updated_at = NOW() WHERE request_id = ? AND receiver_id = ? AND status = 'pending'`,
		requestID, userID)
	if err != nil {
		return err
	}
	rows, _ := result.RowsAffected()
	if rows == 0 {
		return fmt.Errorf("request_not_found_or_not_authorized")
	}
	return nil
}

func (r *RequestRepository) CancelRequest(ctx context.Context, requestID, senderID string) error {
	result, err := r.db.ExecContext(ctx,
		`UPDATE friend_requests SET status = 'cancelled', updated_at = NOW() WHERE request_id = ? AND sender_id = ? AND status = 'pending'`,
		requestID, senderID)
	if err != nil {
		return err
	}
	rows, _ := result.RowsAffected()
	if rows == 0 {
		return fmt.Errorf("request_not_found_or_not_authorized")
	}
	return nil
}
