package model

import "time"

type User struct {
	UserID              string    `json:"user_id"`
	Nickname            string    `json:"nickname"`
	NicknameChangedAt   *time.Time `json:"nickname_changed_at,omitempty"`
	AvatarType          string    `json:"avatar_type"`
	AvatarKey           string    `json:"avatar_key,omitempty"`
	AvatarURL           string    `json:"avatar_url,omitempty"`
	Bio                 string    `json:"bio,omitempty"`
	Goal                string    `json:"goal"`
	GenderIdentity      string    `json:"gender_identity"`
	GenderLocked        bool      `json:"gender_locked"`
	AgeBucket           string    `json:"age_bucket"`
	LookingForGender    string    `json:"looking_for_gender"`
	LookingForAgeMin    string    `json:"looking_for_age_min,omitempty"`
	LookingForAgeMax    string    `json:"looking_for_age_max,omitempty"`
	Status              string    `json:"status"`
	ProfileCompleteness int       `json:"profile_completeness"`
	VacationMode        bool      `json:"vacation_mode"`
	ActiveFriendsCount  int       `json:"active_friends_count"`
	LastSeenAt          *time.Time `json:"last_seen_at,omitempty"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

type Interest struct {
	InterestID int    `json:"interest_id"`
	Name       string `json:"name"`
	NameVI     string `json:"name_vi,omitempty"`
	Category   string `json:"category"`
	Icon       string `json:"icon,omitempty"`
}

type UpdateProfileRequest struct {
	Nickname         string   `json:"nickname"`
	Bio              string   `json:"bio"`
	Goal             string   `json:"goal"`
	GenderIdentity   string   `json:"gender_identity"`
	// PHASE-21 fix (it-test 2026-05-17): age_bucket was collected on wizard
	// step 1 but the BE request struct silently dropped it, so the column
	// stayed NULL on every Gmail-only signup. The wizard finished and the
	// user landed on /home with age_bucket missing — matching-svc then
	// couldn't include them in suggestions. Add the field and the UPDATE
	// clause below picks it up.
	AgeBucket        string   `json:"age_bucket"`
	LookingForGender string   `json:"looking_for_gender"`
	LookingForAgeMin string   `json:"looking_for_age_min"`
	LookingForAgeMax string   `json:"looking_for_age_max"`
	AvatarType       string   `json:"avatar_type"`
	AvatarKey        string   `json:"avatar_key"`
}

type SetInterestsRequest struct {
	InterestIDs []int `json:"interest_ids" validate:"required,min=1,max=10"`
}

type SetPreferencesRequest struct {
	LookingForGender string   `json:"looking_for_gender"`
	LookingForAgeMin string   `json:"looking_for_age_min"`
	LookingForAgeMax string   `json:"looking_for_age_max"`
	Values           []string `json:"values"`
	DealBreakers     []string `json:"deal_breakers"`
}

type ProfileResponse struct {
	User         *User      `json:"user"`
	Interests    []Interest `json:"interests"`
	Values       []string   `json:"values"`
	DealBreakers []string   `json:"deal_breakers"`
}

type PublicProfileResponse struct {
	UserID             string     `json:"user_id"`
	Nickname           string     `json:"nickname"`
	AvatarURL          string     `json:"avatar_url,omitempty"`
	Bio                string     `json:"bio,omitempty"`
	Goal               string     `json:"goal"`
	AgeBucket          string     `json:"age_bucket"`
	GenderIdentity     string     `json:"gender_identity"`
	Interests          []Interest `json:"interests"`
	ProfileCompleteness int       `json:"profile_completeness"`
}

type VacationModeRequest struct {
	Enabled bool `json:"enabled"`
}
