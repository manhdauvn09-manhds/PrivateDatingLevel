package handler

import (
	"database/sql"
	"encoding/json"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/privatedating/admin-svc/internal/model"
)

// AdminHandler handles moderation and admin-facing HTTP routes.
type AdminHandler struct {
	db *sql.DB
}

// NewAdminHandler constructs an AdminHandler.
func NewAdminHandler(db *sql.DB) *AdminHandler {
	return &AdminHandler{db: db}
}

// ─── User Reports ─────────────────────────────────────────────────────────────

// PHASE-19-sec7: allowed report reasons — must mirror schema.sql reports.reason ENUM.
var allowedReportReasons = map[string]struct{}{
	"harassment":              {},
	"spam":                    {},
	"pii_exposure_attempt":    {},
	"identity_reveal_attempt": {},
	"inappropriate_content":   {},
	"fake_profile":            {},
	"other":                   {},
}

const maxReportDescBytes = 1000

// CreateReport handles POST /api/v1/reports
func (h *AdminHandler) CreateReport(c *fiber.Ctx) error {
	reporterID, ok := c.Locals("user_id").(string)
	if !ok || reporterID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req model.CreateReportRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_body",
			"message": "Request body is invalid",
		})
	}
	if req.ReportedID == "" || req.ReportType == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "missing_fields",
			"message": "reported_id and report_type are required",
		})
	}
	// PHASE-19-sec7: enum-validate ReportType + cap Description length.
	if _, allowed := allowedReportReasons[req.ReportType]; !allowed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_report_type",
			"message": "Lý do báo cáo không hợp lệ",
		})
	}
	if len(req.Description) > maxReportDescBytes {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "description_too_long",
			"message": "Mô tả vượt quá 1000 ký tự",
		})
	}
	if reporterID == req.ReportedID {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_target",
			"message": "Cannot report yourself",
		})
	}

	ctx := c.UserContext()

	// Check weekly report limit (10/week). PHASE-19-sec7: fail-closed when DB
	// errors instead of silently letting count=0 bypass the rate limit.
	var weeklyCount int
	if err := h.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM reports WHERE reporter_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
		reporterID).Scan(&weeklyCount); err != nil {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error":   "db_unavailable",
			"message": "Không kiểm tra được hạn mức báo cáo — thử lại sau.",
		})
	}
	if weeklyCount >= 10 {
		return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
			"error":   "report_limit_reached",
			"message": "Bạn đã đạt giới hạn 10 báo cáo trong tuần",
		})
	}

	reportID := uuid.NewString()
	_, err := h.db.ExecContext(ctx,
		`INSERT INTO reports (report_id, reporter_id, reported_id, room_id, message_id, reason, description, status, created_at)
		 VALUES (?, ?, ?, NULLIF(?, ''), NULLIF(?, ''), ?, ?, 'pending', NOW())`,
		reportID, reporterID, req.ReportedID, req.RoomID, req.MessageID, req.ReportType, req.Description)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "create_failed",
			"message": "Failed to submit report",
		})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"report_id": reportID, "status": "submitted"})
}

// GetMyReports handles GET /api/v1/reports/mine
func (h *AdminHandler) GetMyReports(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(string)
	if !ok || userID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	ctx := c.UserContext()
	rows, err := h.db.QueryContext(ctx,
		`SELECT report_id, reporter_id, reported_id, IFNULL(room_id,''), IFNULL(message_id,''),
		        reason, IFNULL(description,''), status, created_at
		 FROM reports WHERE reporter_id = ? ORDER BY created_at DESC LIMIT 50`,
		userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	defer rows.Close()

	var reports []model.Report
	for rows.Next() {
		var r model.Report
		if scanErr := rows.Scan(&r.ReportID, &r.ReporterID, &r.ReportedID, &r.RoomID, &r.MessageID,
			&r.ReportType, &r.Description, &r.Status, &r.CreatedAt); scanErr == nil {
			reports = append(reports, r)
		}
	}
	if reports == nil {
		reports = []model.Report{}
	}
	return c.JSON(fiber.Map{"reports": reports})
}

// ─── Admin Only (guarded by RequireAdmin middleware at router level) ──────────

// ListReports handles GET /api/v1/admin/reports
func (h *AdminHandler) ListReports(c *fiber.Ctx) error {
	ctx := c.UserContext()
	page, _ := strconv.Atoi(c.Query("page", "1"))
	if page < 1 {
		page = 1
	}
	status := c.Query("status", "pending")
	limit := 20
	offset := (page - 1) * limit

	rows, err := h.db.QueryContext(ctx,
		`SELECT report_id, reporter_id, reported_id, IFNULL(room_id,''), IFNULL(message_id,''),
		        reason, IFNULL(description,''), status, created_at
		 FROM reports WHERE status = ? ORDER BY created_at ASC LIMIT ? OFFSET ?`,
		status, limit, offset)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "db_error"})
	}
	defer rows.Close()

	var reports []model.Report
	for rows.Next() {
		var r model.Report
		if scanErr := rows.Scan(&r.ReportID, &r.ReporterID, &r.ReportedID, &r.RoomID, &r.MessageID,
			&r.ReportType, &r.Description, &r.Status, &r.CreatedAt); scanErr == nil {
			reports = append(reports, r)
		}
	}
	if reports == nil {
		reports = []model.Report{}
	}

	var total int
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM reports WHERE status = ?`, status).Scan(&total)

	return c.JSON(model.ReportListResponse{Reports: reports, Total: total, Page: page})
}

// ResolveReport handles PUT /api/v1/admin/reports/:reportID/resolve
func (h *AdminHandler) ResolveReport(c *fiber.Ctx) error {
	adminID, ok := c.Locals("user_id").(string)
	if !ok || adminID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	reportID := c.Params("reportID")
	if reportID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "missing_report_id"})
	}

	var req struct {
		Status     string `json:"status"` // resolved / dismissed
		AdminNotes string `json:"admin_notes"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid_body"})
	}
	if req.Status != "resolved" && req.Status != "dismissed" && req.Status != "under_review" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "invalid_status",
			"message": "status must be resolved, dismissed, or under_review",
		})
	}

	ctx := c.UserContext()
	result, err := h.db.ExecContext(ctx,
		`UPDATE reports SET status = ?, reviewed_by = ?, admin_notes = ?, reviewed_at = NOW()
		 WHERE report_id = ?`,
		req.Status, adminID, req.AdminNotes, reportID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "update_failed"})
	}
	rows, _ := result.RowsAffected()
	if rows == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "report_not_found"})
	}

	h.logAudit(c, adminID, "report", reportID, "resolve_report", fiber.Map{
		"new_status": req.Status,
	})
	return c.JSON(fiber.Map{"status": "updated"})
}

// TakeAction handles POST /api/v1/admin/actions
func (h *AdminHandler) TakeAction(c *fiber.Ctx) error {
	adminID, ok := c.Locals("user_id").(string)
	if !ok || adminID == "" {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req model.AdminAction
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid_body"})
	}
	if req.TargetID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "missing_target",
			"message": "target_id is required",
		})
	}

	ctx := c.UserContext()

	switch req.ActionType {
	case "suspend":
		if req.Duration <= 0 || req.Duration > 365 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "invalid_duration",
				"message": "duration must be 1–365 days",
			})
		}
		suspendUntil := time.Now().AddDate(0, 0, req.Duration)
		_, err := h.db.ExecContext(ctx,
			`UPDATE users SET status = 'suspended', updated_at = NOW() WHERE user_id = ?`, req.TargetID)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "action_failed"})
		}
		// Record in user_strikes.
		_, _ = h.db.ExecContext(ctx,
			`INSERT INTO user_strikes (strike_id, user_id, severity, reason, issued_by, expires_at, created_at)
			 VALUES (?, ?, 'temp_ban', ?, ?, ?, NOW())`,
			uuid.NewString(), req.TargetID, req.Reason, adminID, suspendUntil)
		h.logAudit(c, adminID, "user", req.TargetID, "suspend", fiber.Map{
			"until": suspendUntil.Format("2006-01-02"),
		})

	case "deactivate":
		_, err := h.db.ExecContext(ctx,
			`UPDATE users SET status = 'deactivated', updated_at = NOW() WHERE user_id = ?`, req.TargetID)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "action_failed"})
		}
		_, _ = h.db.ExecContext(ctx,
			`INSERT INTO user_strikes (strike_id, user_id, severity, reason, issued_by, created_at)
			 VALUES (?, ?, 'permanent_ban', ?, ?, NOW())`,
			uuid.NewString(), req.TargetID, req.Reason, adminID)
		h.logAudit(c, adminID, "user", req.TargetID, "deactivate", fiber.Map{"reason": req.Reason})

	case "warn":
		_, _ = h.db.ExecContext(ctx,
			`INSERT INTO user_strikes (strike_id, user_id, severity, reason, issued_by, created_at)
			 VALUES (?, ?, 'warning', ?, ?, NOW())`,
			uuid.NewString(), req.TargetID, req.Reason, adminID)
		h.logAudit(c, adminID, "user", req.TargetID, "warn", fiber.Map{"reason": req.Reason})

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "unknown_action"})
	}

	return c.JSON(fiber.Map{"status": "action_taken", "action": req.ActionType})
}

// GetDashboard handles GET /api/v1/admin/dashboard
func (h *AdminHandler) GetDashboard(c *fiber.Ctx) error {
	ctx := c.UserContext()

	var totalUsers, activeUsers, openReports int
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM users`).Scan(&totalUsers)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE status = 'active'`).Scan(&activeUsers)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM reports WHERE status = 'pending'`).Scan(&openReports)

	var totalRooms, activeRooms int
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM friend_rooms`).Scan(&totalRooms)
	_ = h.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM friend_rooms WHERE status = 'active'`).Scan(&activeRooms)

	return c.JSON(fiber.Map{
		"users": fiber.Map{
			"total":  totalUsers,
			"active": activeUsers,
		},
		"rooms": fiber.Map{
			"total":  totalRooms,
			"active": activeRooms,
		},
		"reports": fiber.Map{
			"open": openReports,
		},
	})
}

// logAudit writes a record to the audit_logs table (append-only).
func (h *AdminHandler) logAudit(c *fiber.Ctx, adminID, entityType, entityID, action string, meta fiber.Map) {
	metaBytes, _ := json.Marshal(meta)
	_, _ = h.db.ExecContext(c.UserContext(),
		`INSERT INTO audit_logs (log_id, actor_type, actor_id, action, entity_type, entity_id, metadata_json, created_at)
		 VALUES (?, 'admin', ?, ?, ?, ?, ?, NOW())`,
		uuid.NewString(), adminID, action, entityType, entityID, string(metaBytes))
}
