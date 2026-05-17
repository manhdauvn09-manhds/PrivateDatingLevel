package repository

import (
	"context"
	"database/sql"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/privatedating/profile-svc/internal/model"
)

// PHASE-19-sec3: PII regex extended beyond VN-only.
//   - email: RFC-ish
//   - phoneVN: legacy VN-format (kept for back-compat)
//   - intlPhone: + country code, 7-15 digit groups
//   - vnIDRegex: CMND (9-digit) / CCCD (12-digit) on word boundary
//   - socialRegex: zalo / telegram / IG / FB handle leak attempt
var (
	emailRegex  = regexp.MustCompile(`[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}`)
	phoneRegex  = regexp.MustCompile(`(\+?84|0)[0-9]{8,10}`)
	intlPhone   = regexp.MustCompile(`\+\d{1,3}[\s\.\-]?\d{2,4}[\s\.\-]?\d{2,4}[\s\.\-]?\d{2,4}`)
	vnIDRegex   = regexp.MustCompile(`\b\d{9}\b|\b\d{12}\b`)
	socialRegex = regexp.MustCompile(`(?i)\b(zalo|telegram|whatsapp|line|insta|ig|fb|facebook)[\s:@\-]*[\w\d._+\-]{3,}`)
)

func filterPII(text string) string {
	text = emailRegex.ReplaceAllString(text, "[email removed]")
	text = phoneRegex.ReplaceAllString(text, "[phone removed]")
	text = intlPhone.ReplaceAllString(text, "[phone removed]")
	text = vnIDRegex.ReplaceAllString(text, "[id removed]")
	text = socialRegex.ReplaceAllString(text, "[social handle removed]")
	return text
}

type ProfileRepository struct {
	db *sql.DB
}

func NewProfileRepository(db *sql.DB) *ProfileRepository {
	return &ProfileRepository{db: db}
}

func (r *ProfileRepository) GetProfile(ctx context.Context, userID string) (*model.User, error) {
	// PHASE-21 fix (caught by scripts/it-test.sh on 2026-05-17): after the
	// schema relaxed nickname / goal / gender_identity / age_bucket /
	// looking_for_gender to NULL (for Gmail-only signup where these aren't
	// known yet), a plain Scan into model.User's string fields blew up on
	// every new user with "converting NULL to string is unsupported", so
	// every GET /profile/me returned 500 and the wizard couldn't load. Wrap
	// every newly-nullable column in IFNULL so Scan always gets a string.
	q := `SELECT user_id, IFNULL(nickname,''), IFNULL(avatar_type,'preset'), IFNULL(avatar_key,''),
		IFNULL(bio,''), IFNULL(goal,'undecided'), IFNULL(gender_identity,''), gender_locked,
		IFNULL(age_bucket,''),
		IFNULL(looking_for_gender,''), IFNULL(looking_for_age_min,''), IFNULL(looking_for_age_max,''),
		status, profile_completeness, vacation_mode, active_friends_count,
		last_seen_at, created_at, updated_at
		FROM users WHERE user_id = ? LIMIT 1`
	row := r.db.QueryRowContext(ctx, q, userID)
	u := &model.User{}
	var lastSeen sql.NullTime
	err := row.Scan(
		&u.UserID, &u.Nickname, &u.AvatarType, &u.AvatarKey,
		&u.Bio, &u.Goal, &u.GenderIdentity, &u.GenderLocked, &u.AgeBucket,
		&u.LookingForGender, &u.LookingForAgeMin, &u.LookingForAgeMax,
		&u.Status, &u.ProfileCompleteness, &u.VacationMode, &u.ActiveFriendsCount,
		&lastSeen, &u.CreatedAt, &u.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get profile: %w", err)
	}
	if lastSeen.Valid {
		u.LastSeenAt = &lastSeen.Time
	}
	return u, nil
}

func (r *ProfileRepository) UpdateProfile(ctx context.Context, userID string, req *model.UpdateProfileRequest) error {
	if req.Bio != "" {
		req.Bio = filterPII(req.Bio)
	}
	q := `UPDATE users SET
		nickname = COALESCE(NULLIF(?, ''), nickname),
		bio = COALESCE(NULLIF(?, ''), bio),
		goal = COALESCE(NULLIF(?, ''), goal),
		gender_identity = COALESCE(NULLIF(?, ''), gender_identity),
		age_bucket = COALESCE(NULLIF(?, ''), age_bucket),
		looking_for_gender = COALESCE(NULLIF(?, ''), looking_for_gender),
		looking_for_age_min = COALESCE(NULLIF(?, ''), looking_for_age_min),
		looking_for_age_max = COALESCE(NULLIF(?, ''), looking_for_age_max),
		avatar_type = COALESCE(NULLIF(?, ''), avatar_type),
		avatar_key = COALESCE(NULLIF(?, ''), avatar_key),
		updated_at = NOW()
		WHERE user_id = ?`
	_, err := r.db.ExecContext(ctx, q,
		req.Nickname, req.Bio, req.Goal, req.GenderIdentity, req.AgeBucket,
		req.LookingForGender, req.LookingForAgeMin, req.LookingForAgeMax,
		req.AvatarType, req.AvatarKey, userID)
	if err != nil {
		return fmt.Errorf("update profile: %w", err)
	}
	return r.UpdateProfileCompleteness(ctx, userID)
}

func (r *ProfileRepository) UpdateProfileCompleteness(ctx context.Context, userID string) error {
	u, err := r.GetProfile(ctx, userID)
	if err != nil || u == nil {
		return err
	}
	score := 0
	if u.Nickname != "" {
		score += 20
	}
	if u.Bio != "" {
		score += 15
	}
	if u.Goal != "undecided" {
		score += 15
	}
	if u.AvatarKey != "" {
		score += 20
	}
	if u.LookingForGender != "" {
		score += 15
	}
	// Check interests
	var cnt int
	_ = r.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM user_interests WHERE user_id = ?`, userID).Scan(&cnt)
	if cnt > 0 {
		score += 15
	}
	_, err = r.db.ExecContext(ctx, `UPDATE users SET profile_completeness = ? WHERE user_id = ?`, score, userID)
	return err
}

func (r *ProfileRepository) GetUserInterests(ctx context.Context, userID string) ([]model.Interest, error) {
	q := `SELECT i.interest_id, i.name, IFNULL(i.name_vi,''), i.category, IFNULL(i.icon,'')
		FROM user_interests ui
		JOIN interests i ON ui.interest_id = i.interest_id
		WHERE ui.user_id = ? AND i.is_active = 1
		ORDER BY i.sort_order`
	rows, err := r.db.QueryContext(ctx, q, userID)
	if err != nil {
		return nil, fmt.Errorf("get user interests: %w", err)
	}
	defer rows.Close()
	var list []model.Interest
	for rows.Next() {
		var i model.Interest
		if err := rows.Scan(&i.InterestID, &i.Name, &i.NameVI, &i.Category, &i.Icon); err != nil {
			continue
		}
		list = append(list, i)
	}
	return list, nil
}

func (r *ProfileRepository) SetUserInterests(ctx context.Context, userID string, ids []int) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(ctx, `DELETE FROM user_interests WHERE user_id = ?`, userID); err != nil {
		return err
	}
	if len(ids) > 0 {
		vals := make([]string, len(ids))
		args := make([]interface{}, 0, len(ids)*2)
		for i, id := range ids {
			vals[i] = "(?, ?)"
			args = append(args, userID, id)
		}
		q := fmt.Sprintf("INSERT IGNORE INTO user_interests (user_id, interest_id) VALUES %s", strings.Join(vals, ","))
		if _, err := tx.ExecContext(ctx, q, args...); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	return r.UpdateProfileCompleteness(ctx, userID)
}

func (r *ProfileRepository) GetAllInterests(ctx context.Context) ([]model.Interest, error) {
	q := `SELECT interest_id, name, IFNULL(name_vi,''), category, IFNULL(icon,'')
		FROM interests WHERE is_active = 1 ORDER BY category, sort_order`
	rows, err := r.db.QueryContext(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []model.Interest
	for rows.Next() {
		var i model.Interest
		if err := rows.Scan(&i.InterestID, &i.Name, &i.NameVI, &i.Category, &i.Icon); err != nil {
			continue
		}
		list = append(list, i)
	}
	return list, nil
}

func (r *ProfileRepository) GetUserValues(ctx context.Context, userID string) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT value_key FROM user_values WHERE user_id = ?`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var vals []string
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err == nil {
			vals = append(vals, v)
		}
	}
	return vals, nil
}

func (r *ProfileRepository) SetUserValues(ctx context.Context, userID string, values []string) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM user_values WHERE user_id = ?`, userID); err != nil {
		return err
	}
	for _, v := range values {
		if _, err := tx.ExecContext(ctx, `INSERT IGNORE INTO user_values (user_id, value_key) VALUES (?, ?)`, userID, v); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (r *ProfileRepository) GetUserDealBreakers(ctx context.Context, userID string) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT db_key FROM user_deal_breakers WHERE user_id = ?`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var dbs []string
	for rows.Next() {
		var d string
		if err := rows.Scan(&d); err == nil {
			dbs = append(dbs, d)
		}
	}
	return dbs, nil
}

func (r *ProfileRepository) SetUserDealBreakers(ctx context.Context, userID string, dbs []string) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM user_deal_breakers WHERE user_id = ?`, userID); err != nil {
		return err
	}
	for _, d := range dbs {
		if _, err := tx.ExecContext(ctx, `INSERT IGNORE INTO user_deal_breakers (user_id, db_key) VALUES (?, ?)`, userID, d); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (r *ProfileRepository) UpdateAvatarKey(ctx context.Context, userID, avatarKey, avatarType string) error {
	_, err := r.db.ExecContext(ctx, `UPDATE users SET avatar_key = ?, avatar_type = ?, updated_at = NOW() WHERE user_id = ?`,
		avatarKey, avatarType, userID)
	return err
}

func (r *ProfileRepository) ToggleVacationMode(ctx context.Context, userID string, enabled bool) error {
	if enabled {
		_, err := r.db.ExecContext(ctx, `UPDATE users SET vacation_mode = 1, vacation_started_at = NOW() WHERE user_id = ?`, userID)
		return err
	}
	_, err := r.db.ExecContext(ctx, `UPDATE users SET vacation_mode = 0, vacation_started_at = NULL WHERE user_id = ?`, userID)
	return err
}

func (r *ProfileRepository) GetPublicProfile(ctx context.Context, userID string) (*model.PublicProfileResponse, error) {
	q := `SELECT user_id, nickname, IFNULL(avatar_key,''), IFNULL(bio,''),
		goal, age_bucket, gender_identity, profile_completeness
		FROM users WHERE user_id = ? AND status = 'active' LIMIT 1`
	row := r.db.QueryRowContext(ctx, q, userID)
	p := &model.PublicProfileResponse{}
	var avatarKey string
	if err := row.Scan(&p.UserID, &p.Nickname, &avatarKey, &p.Bio,
		&p.Goal, &p.AgeBucket, &p.GenderIdentity, &p.ProfileCompleteness); err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	interests, _ := r.GetUserInterests(ctx, userID)
	p.Interests = interests
	return p, nil
}

func (r *ProfileRepository) UpdateLastSeen(ctx context.Context, userID string) {
	now := time.Now()
	_ = now
	r.db.ExecContext(ctx, `UPDATE users SET last_seen_at = NOW() WHERE user_id = ?`, userID)
}
