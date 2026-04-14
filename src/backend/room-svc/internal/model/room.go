package model

import "time"

type FriendRequest struct {
	RequestID       string    `json:"request_id"`
	SenderID        string    `json:"sender_id"`
	ReceiverID      string    `json:"receiver_id"`
	IntroMessage    string    `json:"intro_message,omitempty"`
	Status          string    `json:"status"`
	CreatedAt       time.Time `json:"created_at"`
	ExpiresAt       time.Time `json:"expires_at"`
	// Joined fields
	SenderNickname   string `json:"sender_nickname,omitempty"`
	SenderAvatarKey  string `json:"sender_avatar_url,omitempty"`
	ReceiverNickname string `json:"receiver_nickname,omitempty"`
}

type FriendRoom struct {
	RoomID           string    `json:"room_id"`
	UserAID          string    `json:"user_a_id"`
	UserBID          string    `json:"user_b_id"`
	CurrentLevel     int       `json:"current_level"`
	Status           string    `json:"status"`
	LevelStartedAt   time.Time `json:"level_started_at"`
	LevelEligibleAt  time.Time `json:"level_eligible_at"`
	CreatedAt        time.Time `json:"created_at"`
	ClosedAt         *time.Time `json:"closed_at,omitempty"`
	// Joined fields
	PartnerID        string `json:"partner_id,omitempty"`
	PartnerNickname  string `json:"partner_nickname,omitempty"`
	PartnerAvatarKey string `json:"partner_avatar_url,omitempty"`
	UnreadCount      int    `json:"unread_count"`
}

type ActiveFriend struct {
	UserID    string `json:"user_id"`
	Nickname  string `json:"nickname"`
	AvatarKey string `json:"avatar_url,omitempty"`
	IsOnline  bool   `json:"is_online"`
	RoomID    string `json:"room_id"`
}

type Message struct {
	MessageID    string    `json:"message_id"`
	RoomID       string    `json:"room_id"`
	SenderID     string    `json:"sender_id"`
	Content      string    `json:"content"`
	ContentType  string    `json:"content_type"`
	IsPIIFlagged bool      `json:"is_pii_flagged"`
	ReplyToID    string    `json:"reply_to_id,omitempty"`
	IsDeleted    bool      `json:"is_deleted"`
	CreatedAt    time.Time `json:"created_at"`
}

type SendRequestBody struct {
	ReceiverID   string `json:"receiver_id"`
	IntroMessage string `json:"intro_message"`
}

type SendMessageBody struct {
	Content     string `json:"content"`
	ContentType string `json:"content_type"`
	ReplyToID   string `json:"reply_to_id"`
}

type LevelVoteBody struct {
	Vote                string `json:"vote"` // continue/stop
	CompatibilityRating int    `json:"compatibility_rating"`
	PrivateNotes        string `json:"private_notes"`
	ChkRespectful       *bool  `json:"chk_respectful"`
	ChkCommunication    *bool  `json:"chk_communication"`
	ChkCompatible       *bool  `json:"chk_compatible"`
	ChkSharedValues     *bool  `json:"chk_shared_values"`
	ChkTrustBuilding    *bool  `json:"chk_trust_building"`
}

type WSMessage struct {
	Type    string      `json:"type"`
	Payload interface{} `json:"payload"`
}

// WS message types
const (
	WSTypeNewMessage      = "new_message"
	WSTypeRequestReceived = "request_received"
	WSTypeFriendOnline    = "friend_online"
	WSTypeFriendOffline   = "friend_offline"
	WSTypeLevelUp         = "level_up"
	WSTypeRoomClosed      = "room_closed"
)
