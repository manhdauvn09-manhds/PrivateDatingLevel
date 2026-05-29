package repository

import (
	"context"
	"database/sql"
	"fmt"
	"regexp"
	"time"

	"github.com/google/uuid"
	"github.com/privatedating/room-svc/internal/model"
	"github.com/redis/go-redis/v9"
)

var (
	emailRegex = regexp.MustCompile(`[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}`)
	phoneRegex = regexp.MustCompile(`(\+?84|0)[0-9]{8,10}`)
)

func filterPII(text string) (string, bool) {
	clean := emailRegex.ReplaceAllString(text, "[removed]")
	clean = phoneRegex.ReplaceAllString(clean, "[removed]")
	return clean, clean != text
}

type RoomRepository struct {
	db  *sql.DB
	rdb *redis.Client
}

func NewRoomRepository(db *sql.DB, rdb *redis.Client) *RoomRepository {
	return &RoomRepository{db: db, rdb: rdb}
}

func (r *RoomRepository) GetRoomByID(ctx context.Context, roomID, userID string) (*model.FriendRoom, error) {
	q := `SELECT rm.room_id, rm.user_a_id, rm.user_b_id, rm.current_level, rm.status,
		rm.level_started_at, rm.level_eligible_at, rm.created_at, rm.closed_at,
		u.user_id, u.nickname, IFNULL(u.avatar_key,'')
		FROM friend_rooms rm
		JOIN users u ON (CASE WHEN rm.user_a_id = ? THEN rm.user_b_id ELSE rm.user_a_id END = u.user_id)
		WHERE rm.room_id = ? AND (rm.user_a_id = ? OR rm.user_b_id = ?)`
	row := r.db.QueryRowContext(ctx, q, userID, roomID, userID, userID)
	var fr model.FriendRoom
	var closedAt sql.NullTime
	err := row.Scan(&fr.RoomID, &fr.UserAID, &fr.UserBID, &fr.CurrentLevel, &fr.Status,
		&fr.LevelStartedAt, &fr.LevelEligibleAt, &fr.CreatedAt, &closedAt,
		&fr.PartnerID, &fr.PartnerNickname, &fr.PartnerAvatarKey)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get room: %w", err)
	}
	if closedAt.Valid {
		fr.ClosedAt = &closedAt.Time
	}
	return &fr, nil
}

func (r *RoomRepository) GetUserRooms(ctx context.Context, userID string) ([]model.FriendRoom, error) {
	q := `SELECT rm.room_id, rm.user_a_id, rm.user_b_id, rm.current_level, rm.status,
		rm.level_started_at, rm.level_eligible_at, rm.created_at,
		u.user_id, u.nickname, IFNULL(u.avatar_key,'')
		FROM friend_rooms rm
		JOIN users u ON (CASE WHEN rm.user_a_id = ? THEN rm.user_b_id ELSE rm.user_a_id END = u.user_id)
		WHERE (rm.user_a_id = ? OR rm.user_b_id = ?) AND rm.status = 'active'
		ORDER BY rm.updated_at DESC`
	rows, err := r.db.QueryContext(ctx, q, userID, userID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []model.FriendRoom
	for rows.Next() {
		var fr model.FriendRoom
		if err := rows.Scan(&fr.RoomID, &fr.UserAID, &fr.UserBID, &fr.CurrentLevel, &fr.Status,
			&fr.LevelStartedAt, &fr.LevelEligibleAt, &fr.CreatedAt,
			&fr.PartnerID, &fr.PartnerNickname, &fr.PartnerAvatarKey); err != nil {
			continue
		}
		// Check online status from Redis
		onlineKey := fmt.Sprintf("online_status:%s", fr.PartnerID)
		fr.UnreadCount = 0 // TODO: implement unread count
		_ = onlineKey
		list = append(list, fr)
	}
	return list, nil
}

func (r *RoomRepository) GetActiveFriends(ctx context.Context, userID string) ([]model.ActiveFriend, error) {
	q := `SELECT rm.room_id,
		u.user_id, u.nickname, IFNULL(u.avatar_key,'')
		FROM friend_rooms rm
		JOIN users u ON (CASE WHEN rm.user_a_id = ? THEN rm.user_b_id ELSE rm.user_a_id END = u.user_id)
		WHERE (rm.user_a_id = ? OR rm.user_b_id = ?) AND rm.status = 'active' AND rm.current_level >= 1
		LIMIT 20`
	rows, err := r.db.QueryContext(ctx, q, userID, userID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []model.ActiveFriend
	for rows.Next() {
		var af model.ActiveFriend
		if err := rows.Scan(&af.RoomID, &af.UserID, &af.Nickname, &af.AvatarKey); err != nil {
			continue
		}
		// Check online status from Redis
		onlineKey := fmt.Sprintf("online_status:%s", af.UserID)
		val, _ := r.rdb.Get(ctx, onlineKey).Result()
		af.IsOnline = val == "1"
		list = append(list, af)
	}
	return list, nil
}

func (r *RoomRepository) SubmitLevelVote(ctx context.Context, roomID, voterID string, vote model.LevelVoteBody) error {
	// Issue #11: Validate vote enum value
	if vote.Vote != "continue" && vote.Vote != "stop" {
		return fmt.Errorf("invalid_vote: vote must be 'continue' or 'stop', got '%s'", vote.Vote)
	}

	// P0-#3: serialize concurrent votes by locking the room row (SELECT ... FOR
	// UPDATE) inside a transaction. Without it two simultaneous votes can both
	// observe "both voted" and level the room up / decrement counts twice.
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback()

	var currentLevel int
	var userAID, userBID string
	var eligibleAt time.Time
	err = tx.QueryRowContext(ctx,
		`SELECT current_level, user_a_id, user_b_id, level_eligible_at FROM friend_rooms
		WHERE room_id = ? AND (user_a_id = ? OR user_b_id = ?) AND status = 'active' FOR UPDATE`,
		roomID, voterID, voterID).Scan(&currentLevel, &userAID, &userBID, &eligibleAt)
	if err == sql.ErrNoRows {
		return fmt.Errorf("room_not_found")
	}
	if err != nil {
		return err
	}
	if time.Now().Before(eligibleAt) {
		return fmt.Errorf("not_yet_eligible")
	}

	// P0-#3: persist the optional checklist fields (previously silently dropped).
	// *bool args map to NULL when nil, TINYINT(1) otherwise.
	voteID := uuid.NewString()
	_, err = tx.ExecContext(ctx,
		`INSERT INTO level_votes
		    (vote_id, room_id, voter_id, from_level, vote, compatibility_rating, private_notes,
		     chk_respectful, chk_communication, chk_compatible, chk_shared_values, chk_trust_building)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON DUPLICATE KEY UPDATE
		    vote = VALUES(vote),
		    compatibility_rating = VALUES(compatibility_rating),
		    private_notes = VALUES(private_notes),
		    chk_respectful = VALUES(chk_respectful),
		    chk_communication = VALUES(chk_communication),
		    chk_compatible = VALUES(chk_compatible),
		    chk_shared_values = VALUES(chk_shared_values),
		    chk_trust_building = VALUES(chk_trust_building)`,
		voteID, roomID, voterID, currentLevel, vote.Vote, vote.CompatibilityRating, vote.PrivateNotes,
		vote.ChkRespectful, vote.ChkCommunication, vote.ChkCompatible, vote.ChkSharedValues, vote.ChkTrustBuilding)
	if err != nil {
		return fmt.Errorf("insert vote: %w", err)
	}

	if err := r.processVotes(ctx, tx, roomID, currentLevel, userAID, userBID); err != nil {
		return err
	}
	return tx.Commit()
}

// processVotes runs inside the caller's transaction (room row already locked) so
// the read-then-decide-then-write sequence is race-free.
func (r *RoomRepository) processVotes(ctx context.Context, tx *sql.Tx, roomID string, currentLevel int, userA, userB string) error {
	rows, err := tx.QueryContext(ctx,
		`SELECT voter_id, vote FROM level_votes WHERE room_id = ? AND from_level = ?`,
		roomID, currentLevel)
	if err != nil {
		return err
	}
	votes := map[string]string{}
	for rows.Next() {
		var voterID, vote string
		if err := rows.Scan(&voterID, &vote); err == nil {
			votes[voterID] = vote
		}
	}
	rows.Close() // must close before issuing further queries on the same tx

	// Only process if both voted
	if len(votes) < 2 {
		return nil
	}
	voteA, okA := votes[userA]
	voteB, okB := votes[userB]
	if !okA || !okB {
		return nil
	}

	if voteA == "stop" || voteB == "stop" {
		// Close room
		if _, err = tx.ExecContext(ctx,
			`UPDATE friend_rooms SET status = 'closed', close_reason = 'vote_stop', closed_at = NOW() WHERE room_id = ?`,
			roomID); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx,
			`UPDATE level_history SET ended_at = NOW(), outcome = 'stopped' WHERE room_id = ? AND outcome = 'active'`,
			roomID); err != nil {
			return err
		}
		// Decrement active friends count
		if _, err = tx.ExecContext(ctx,
			`UPDATE users SET active_friends_count = GREATEST(0, active_friends_count - 1) WHERE user_id IN (?, ?)`,
			userA, userB); err != nil {
			return err
		}
	} else {
		// Both continue - level up (max level 5)
		if currentLevel < 5 {
			newLevel := currentLevel + 1
			// Get min_days for new level
			var minDays int
			_ = tx.QueryRowContext(ctx, `SELECT min_days FROM level_config WHERE level = ?`, newLevel).Scan(&minDays)
			now := time.Now()
			newEligible := now.AddDate(0, 0, minDays)

			if _, err = tx.ExecContext(ctx,
				`UPDATE friend_rooms SET current_level = ?, level_started_at = ?, level_eligible_at = ?, updated_at = NOW() WHERE room_id = ?`,
				newLevel, now, newEligible, roomID); err != nil {
				return err
			}
			if _, err = tx.ExecContext(ctx,
				`UPDATE level_history SET ended_at = ?, outcome = 'progressed' WHERE room_id = ? AND outcome = 'active'`,
				now, roomID); err != nil {
				return err
			}
			if _, err = tx.ExecContext(ctx,
				`INSERT INTO level_history (history_id, room_id, level, started_at, outcome) VALUES (?, ?, ?, ?, 'active')`,
				uuid.NewString(), roomID, newLevel, now); err != nil {
				return err
			}
		}
	}
	return nil
}

func (r *RoomRepository) CloseRoom(ctx context.Context, roomID, userID, reason string) error {
	result, err := r.db.ExecContext(ctx,
		`UPDATE friend_rooms SET status = 'closed', close_reason = ?, closed_at = NOW()
		WHERE room_id = ? AND (user_a_id = ? OR user_b_id = ?) AND status = 'active'`,
		reason, roomID, userID, userID)
	if err != nil {
		return err
	}
	rows, _ := result.RowsAffected()
	if rows == 0 {
		return fmt.Errorf("room_not_found_or_not_active")
	}

	// Decrement active friends count for both users
	var userA, userB string
	r.db.QueryRowContext(ctx, `SELECT user_a_id, user_b_id FROM friend_rooms WHERE room_id = ?`, roomID).Scan(&userA, &userB)
	_, _ = r.db.ExecContext(ctx,
		`UPDATE users SET active_friends_count = GREATEST(0, active_friends_count - 1) WHERE user_id IN (?, ?)`,
		userA, userB)
	return nil
}

// Message operations
func (r *RoomRepository) SendMessage(ctx context.Context, roomID, senderID string, body model.SendMessageBody) (*model.Message, error) {
	// Verify user is in room
	var count int
	err := r.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM friend_rooms WHERE room_id = ? AND (user_a_id = ? OR user_b_id = ?) AND status = 'active'`,
		roomID, senderID, senderID).Scan(&count)
	if err != nil || count == 0 {
		return nil, fmt.Errorf("not_in_room")
	}

	// PII filter
	content, isPII := filterPII(body.Content)
	contentType := body.ContentType
	if contentType == "" {
		contentType = "text"
	}

	msgID := uuid.NewString()
	expiresAt := time.Now().AddDate(0, 0, 90) // 90 day retention
	_, err = r.db.ExecContext(ctx,
		`INSERT INTO messages (message_id, room_id, sender_id, content, content_type, is_pii_flagged, reply_to_id, expires_at)
		VALUES (?, ?, ?, ?, ?, ?, NULLIF(?, ''), ?)`,
		msgID, roomID, senderID, []byte(content), contentType, isPII, body.ReplyToID, expiresAt)
	if err != nil {
		return nil, fmt.Errorf("send message: %w", err)
	}

	// Update room updated_at for sorting
	_, _ = r.db.ExecContext(ctx, `UPDATE friend_rooms SET updated_at = NOW() WHERE room_id = ?`, roomID)

	return &model.Message{
		MessageID:    msgID,
		RoomID:       roomID,
		SenderID:     senderID,
		Content:      content,
		ContentType:  contentType,
		IsPIIFlagged: isPII,
		ReplyToID:    body.ReplyToID,
		CreatedAt:    time.Now(),
	}, nil
}

func (r *RoomRepository) GetMessages(ctx context.Context, roomID, userID string, limit, offset int) ([]model.Message, error) {
	// Verify user is in room
	var count int
	err := r.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM friend_rooms WHERE room_id = ? AND (user_a_id = ? OR user_b_id = ?)`,
		roomID, userID, userID).Scan(&count)
	if err != nil || count == 0 {
		return nil, fmt.Errorf("not_in_room")
	}

	if limit <= 0 || limit > 50 {
		limit = 50
	}
	q := `SELECT message_id, room_id, sender_id, CAST(content AS CHAR), content_type,
		is_pii_flagged, IFNULL(reply_to_id,''), is_deleted, created_at
		FROM messages
		WHERE room_id = ? AND is_deleted = 0 AND (expires_at IS NULL OR expires_at > NOW())
		ORDER BY created_at DESC LIMIT ? OFFSET ?`
	rows, err := r.db.QueryContext(ctx, q, roomID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var msgs []model.Message
	for rows.Next() {
		var m model.Message
		if err := rows.Scan(&m.MessageID, &m.RoomID, &m.SenderID, &m.Content, &m.ContentType,
			&m.IsPIIFlagged, &m.ReplyToID, &m.IsDeleted, &m.CreatedAt); err != nil {
			continue
		}
		msgs = append(msgs, m)
	}
	return msgs, nil
}
