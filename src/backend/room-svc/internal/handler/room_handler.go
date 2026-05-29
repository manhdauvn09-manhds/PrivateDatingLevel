package handler

import (
	"strconv"

	fws "github.com/gofiber/websocket/v2"
	"github.com/gofiber/fiber/v2"

	"github.com/privatedating/room-svc/internal/model"
	"github.com/privatedating/room-svc/internal/repository"
	"github.com/privatedating/room-svc/internal/websocket"
)

type RoomHandler struct {
	requestRepo *repository.RequestRepository
	roomRepo    *repository.RoomRepository
	hub         *websocket.Hub
}

func NewRoomHandler(requestRepo *repository.RequestRepository, roomRepo *repository.RoomRepository, hub *websocket.Hub) *RoomHandler {
	return &RoomHandler{requestRepo: requestRepo, roomRepo: roomRepo, hub: hub}
}

// extractUserID safely reads the authenticated user ID from Fiber Locals.
func extractUserID(c *fiber.Ctx) (string, bool) {
	userID, ok := c.Locals("user_id").(string)
	return userID, ok && userID != ""
}

// ─── Friend Requests ─────────────────────────────────────────────────────────

func (h *RoomHandler) SendRequest(c *fiber.Ctx) error {
	senderID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var body model.SendRequestBody
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	if body.ReceiverID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "missing_receiver",
			"message": "receiver_id is required",
		})
	}
	if body.ReceiverID == senderID {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "self_request",
			"message": "Cannot send request to yourself",
		})
	}

	req, err := h.requestRepo.CreateRequest(c.UserContext(), senderID, body.ReceiverID, body.IntroMessage)
	if err != nil {
		switch err.Error() {
		case "weekly_limit_reached":
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
				"error":   "weekly_limit_reached",
				"message": "Bạn đã gửi quá 15 lời mời trong tuần này",
			})
		case "request_exists":
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error":   "request_exists",
				"message": "Đã có lời mời giữa hai người",
			})
		case "max_active_friends":
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error":   "max_active_friends",
				"message": "Bạn đã đạt giới hạn 5 bạn bè đang hoạt động",
			})
		case "blocked":
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "blocked",
				"message": "Không thể gửi lời mời tới người này",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "create_failed",
			"message": "Failed to send request",
		})
	}

	// Notify receiver via WebSocket.
	h.hub.SendToUser(body.ReceiverID, websocket.WSMessage{
		Type:    model.WSTypeRequestReceived,
		Payload: req,
	})

	return c.Status(fiber.StatusCreated).JSON(req)
}

func (h *RoomHandler) GetIncomingRequests(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	list, err := h.requestRepo.GetIncomingRequests(c.UserContext(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	if list == nil {
		list = []model.FriendRequest{}
	}
	return c.JSON(fiber.Map{"requests": list, "total": len(list)})
}

func (h *RoomHandler) GetSentRequests(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	list, err := h.requestRepo.GetSentRequests(c.UserContext(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	if list == nil {
		list = []model.FriendRequest{}
	}
	return c.JSON(fiber.Map{"requests": list, "total": len(list)})
}

func (h *RoomHandler) AcceptRequest(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	requestID := c.Params("requestID")

	room, err := h.requestRepo.AcceptRequest(c.UserContext(), requestID, userID)
	if err != nil {
		switch err.Error() {
		case "request_not_found":
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error":   "not_found",
				"message": "Lời mời không tồn tại",
			})
		case "not_authorized":
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "forbidden",
				"message": "Không có quyền chấp nhận lời mời này",
			})
		case "request_not_pending":
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error":   "not_pending",
				"message": "Lời mời không ở trạng thái chờ",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "accept_failed",
			"message": "Failed to accept request",
		})
	}
	return c.JSON(room)
}

func (h *RoomHandler) DeclineRequest(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	requestID := c.Params("requestID")
	if err := h.requestRepo.DeclineRequest(c.UserContext(), requestID, userID); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "decline_failed",
			"message": "Failed to decline request",
		})
	}
	return c.JSON(fiber.Map{"status": "declined"})
}

func (h *RoomHandler) CancelRequest(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	requestID := c.Params("requestID")
	if err := h.requestRepo.CancelRequest(c.UserContext(), requestID, userID); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "cancel_failed",
			"message": "Failed to cancel request",
		})
	}
	return c.JSON(fiber.Map{"status": "cancelled"})
}

// ─── Friend Rooms ─────────────────────────────────────────────────────────────

func (h *RoomHandler) GetMyRooms(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	rooms, err := h.roomRepo.GetUserRooms(c.UserContext(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	if rooms == nil {
		rooms = []model.FriendRoom{}
	}
	return c.JSON(fiber.Map{"rooms": rooms, "total": len(rooms)})
}

func (h *RoomHandler) GetActiveFriends(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	friends, err := h.roomRepo.GetActiveFriends(c.UserContext(), userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	if friends == nil {
		friends = []model.ActiveFriend{}
	}
	return c.JSON(fiber.Map{"friends": friends})
}

func (h *RoomHandler) GetRoom(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	roomID := c.Params("roomID")
	room, err := h.roomRepo.GetRoomByID(c.UserContext(), roomID, userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	if room == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error":   "not_found",
			"message": "Phòng không tồn tại",
		})
	}
	return c.JSON(room)
}

func (h *RoomHandler) GetMessages(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	roomID := c.Params("roomID")

	limit, _ := strconv.Atoi(c.Query("limit", "50"))
	offset, _ := strconv.Atoi(c.Query("offset", "0"))
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	if offset < 0 {
		offset = 0
	}

	msgs, err := h.roomRepo.GetMessages(c.UserContext(), roomID, userID, limit, offset)
	if err != nil {
		if err.Error() == "not_in_room" {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "forbidden",
				"message": "Bạn không thuộc phòng này",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	if msgs == nil {
		msgs = []model.Message{}
	}
	return c.JSON(fiber.Map{"messages": msgs, "total": len(msgs)})
}

func (h *RoomHandler) SendMessage(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	roomID := c.Params("roomID")

	var body model.SendMessageBody
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	if body.Content == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "empty_content",
			"message": "Message cannot be empty",
		})
	}

	ctx := c.UserContext()
	msg, err := h.roomRepo.SendMessage(ctx, roomID, userID, body)
	if err != nil {
		if err.Error() == "not_in_room" {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "forbidden",
				"message": "Bạn không thuộc phòng này",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "send_failed",
			"message": "Failed to send message",
		})
	}

	// Notify partner via WebSocket.
	room, _ := h.roomRepo.GetRoomByID(ctx, roomID, userID)
	if room != nil {
		h.hub.SendToUser(room.PartnerID, websocket.WSMessage{
			Type:    model.WSTypeNewMessage,
			Payload: msg,
		})
	}

	return c.Status(fiber.StatusCreated).JSON(msg)
}

func (h *RoomHandler) SubmitLevelVote(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	roomID := c.Params("roomID")

	var body model.LevelVoteBody
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	if body.Vote != "continue" && body.Vote != "stop" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_vote",
			"message": "vote must be 'continue' or 'stop'",
		})
	}
	if err := h.roomRepo.SubmitLevelVote(c.UserContext(), roomID, userID, body); err != nil {
		switch err.Error() {
		case "room_not_found":
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error":   "not_found",
				"message": "Phòng không tồn tại",
			})
		case "not_yet_eligible":
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error":   "not_eligible",
				"message": "Chưa đủ thời gian để nâng cấp",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "vote_failed",
			"message": "Failed to submit vote",
		})
	}
	return c.JSON(fiber.Map{"status": "vote_submitted"})
}

func (h *RoomHandler) CloseRoom(c *fiber.Ctx) error {
	userID, ok := extractUserID(c)
	if !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	roomID := c.Params("roomID")
	ctx := c.UserContext()

	if err := h.roomRepo.CloseRoom(ctx, roomID, userID, "vote_stop"); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "close_failed",
			"message": "Failed to close room",
		})
	}

	// Notify partner.
	room, _ := h.roomRepo.GetRoomByID(ctx, roomID, userID)
	if room != nil {
		h.hub.SendToUser(room.PartnerID, websocket.WSMessage{
			Type:    model.WSTypeRoomClosed,
			Payload: fiber.Map{"room_id": roomID},
		})
	}
	return c.JSON(fiber.Map{"status": "closed"})
}

// ─── WebSocket ────────────────────────────────────────────────────────────────

func (h *RoomHandler) HandleWebSocket(c *fws.Conn) {
	userID, ok := c.Locals("user_id").(string)
	if !ok || userID == "" {
		c.Close()
		return
	}
	h.hub.HandleClient(c, userID)
}
