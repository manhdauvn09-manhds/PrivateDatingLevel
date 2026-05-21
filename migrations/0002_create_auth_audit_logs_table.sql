-- Issue #14: Create audit logging table for auth actions

CREATE TABLE IF NOT EXISTS auth_audit_logs (
    id CHAR(36) NOT NULL PRIMARY KEY DEFAULT (UUID()),
    user_id CHAR(36) NOT NULL COMMENT 'User ID from JWT or session',
    action VARCHAR(50) NOT NULL COMMENT 'token_generated, token_refreshed, logout, login_success, login_failed',
    ip_hash VARCHAR(64) NOT NULL COMMENT 'Hash of user IP for privacy',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_user_id (user_id),
    INDEX idx_action (action),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
