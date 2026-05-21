-- Issue #12: Add compound index for verification queries
-- This index speeds up queries filtering by is_active, verification_status, and next_verification_due_at
-- Typical query: SELECT * FROM identity_records WHERE is_active = 1 AND verification_status = 'pending' AND next_verification_due_at < NOW()

-- Start transaction for safety
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- Drop existing separate indexes if they will be replaced by compound index
-- (Keep them for now for backward compatibility, they won't hurt)

-- Add compound index covering the three columns used in verification checks
ALTER TABLE identity_records
ADD INDEX idx_verify_compound (is_active, verification_status, next_verification_due_at);

-- Verify index was created
SHOW INDEX FROM identity_records WHERE Key_name = 'idx_verify_compound';
