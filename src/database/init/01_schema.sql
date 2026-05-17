-- ============================================================
-- PRIVATE LEVELUP DATING — DATABASE SCHEMA
-- MySQL 8.0+
-- Version: 1.1 (added is_admin to users table)
-- Architecture: 2 schemas (identity_zone + dating_zone)
--   identity_zone : high-security, restricted access, handles PII
--   dating_zone   : fully anonymous, operational data
-- ============================================================

-- ============================================================
-- SCHEMA 1: IDENTITY ZONE
-- Access: Verification Service only. Ops/Admin have NO read access.
-- ============================================================

CREATE DATABASE IF NOT EXISTS identity_zone
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE identity_zone;

-- ------------------------------------------------------------
-- Table: identity_records
-- Stores the link between real identity (hashed/encrypted)
-- and the anonymous user_pseudo_id used in dating_zone.
-- ------------------------------------------------------------
CREATE TABLE identity_records (
    id                        CHAR(36)      NOT NULL DEFAULT (UUID()),
    -- HMAC-SHA256(lower(email), server_pepper) — irreversible, for dedup/re-login
    email_fingerprint         VARCHAR(64)   NOT NULL,
    -- AES-GCM encrypted email (optional vault mode; NULL if using fingerprint-only mode)
    email_encrypted           VARBINARY(512) DEFAULT NULL,
    -- UUID that links this identity to dating_zone.users.user_id
    user_pseudo_id            CHAR(36)      NOT NULL,
    -- Verification state
    verification_status       ENUM('pending','verified','failed','deactivated','suspended')
                                            NOT NULL DEFAULT 'pending',
    marital_status            ENUM('not_married','married','unknown')
                                            NOT NULL DEFAULT 'unknown',
    -- Age stored as bucket only (no DOB). Nullable because Gmail-only sign-up
    -- (PHASE-21) collects this in the profile-setup wizard, not at IdP
    -- callback time. Original company-SSO flow back-filled it from HR.
    age_bucket                ENUM('18-24','25-30','31-35','36-40','41-45','46+')
                                            DEFAULT NULL,
    -- Gender originally sourced from HR; now self-reported in setup wizard.
    -- Column name kept to avoid a destructive rename. gender_source='hr'
    -- stays in the enum for legacy rows; new rows always 'self'.
    gender_from_hr            ENUM('male','female','not_provided')
                                            NOT NULL DEFAULT 'not_provided',
    gender_source             ENUM('hr','self') NOT NULL DEFAULT 'self',
    -- Verification schedule
    last_verified_at          DATETIME      NOT NULL,
    next_verification_due_at  DATETIME      NOT NULL COMMENT 'last_verified_at + 180 days',
    -- Soft delete / account active flag
    is_active                 TINYINT(1)    NOT NULL DEFAULT 1,
    created_at                DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                            ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_email_fingerprint  (email_fingerprint),
    UNIQUE KEY uq_user_pseudo_id     (user_pseudo_id),
    INDEX idx_next_verify            (next_verification_due_at),
    INDEX idx_verification_status    (verification_status)
) ENGINE = InnoDB
  COMMENT = 'Identity vault — PII zone. Ops admin has NO SELECT privilege on this table.';


-- ------------------------------------------------------------
-- Table: verification_audit
-- Immutable audit trail of every verification event.
-- Append-only (no UPDATE/DELETE privileges granted).
-- ------------------------------------------------------------
CREATE TABLE verification_audit (
    id                    CHAR(36)     NOT NULL DEFAULT (UUID()),
    identity_record_id    CHAR(36)     NOT NULL,
    event_type            ENUM(
                            'initial_verify',
                            're_verify_pass',
                            're_verify_fail',
                            'marital_changed',
                            'status_change',
                            'deactivated',
                            'reactivated'
                          )            NOT NULL,
    old_status            VARCHAR(32)  DEFAULT NULL,
    new_status            VARCHAR(32)  DEFAULT NULL,
    triggered_by          ENUM('user_login','scheduled_job','admin','system')
                                       NOT NULL,
    marital_changed       TINYINT(1)   NOT NULL DEFAULT 0,
    ip_hash               VARCHAR(64)  DEFAULT NULL COMMENT 'HMAC of IP, not raw IP',
    created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_identity_record  (identity_record_id),
    INDEX idx_created_at       (created_at)
) ENGINE = InnoDB
  COMMENT = 'Append-only audit log for identity verification events.';


-- ============================================================
-- SCHEMA 2: DATING ZONE
-- Fully anonymous. No PII. References users by user_pseudo_id.
-- ============================================================

CREATE DATABASE IF NOT EXISTS dating_zone
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE dating_zone;

-- ============================================================
-- CONFIGURATION TABLES
-- ============================================================

-- ------------------------------------------------------------
-- Table: level_config
-- Admin-configurable minimum days per level.
-- ------------------------------------------------------------
CREATE TABLE level_config (
    level           TINYINT UNSIGNED NOT NULL COMMENT '1 to 5',
    -- NULL allowed for terminal level (L5 — no min_days before next level).
    min_days        SMALLINT UNSIGNED NULL,
    label           VARCHAR(64)      NOT NULL,
    description     VARCHAR(255),
    features_json   JSON             COMMENT 'Features unlocked: text, voice, reveal, commit…',
    updated_at      DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP
                                     ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (level)
) ENGINE = InnoDB COMMENT = 'Configurable level timing. Managed by admin.';

INSERT INTO level_config (level, min_days, label, description, features_json) VALUES
(1,  7,  'First Spark',       'Text chat only, icebreaker questions enabled',
     '{"text_chat":true,"voice_call":false,"icebreakers":true,"voice_note":false}'),
(2, 10,  'Getting Closer',    'Text chat continues; voice note unlocked',
     '{"text_chat":true,"voice_call":false,"icebreakers":true,"voice_note":true}'),
(3, 14,  'Deeper Connection', 'Voice call (masked) unlocked',
     '{"text_chat":true,"voice_call":true,"icebreakers":false,"voice_note":true}'),
(4, 14,  'Serious Territory', 'All chat/voice features; reveal options visible but locked until L5',
     '{"text_chat":true,"voice_call":true,"voice_note":true,"reveal_preview":true}'),
(5, NULL,'Reveal & Decide',   'Mutual reveal, schedule date, and commit options unlocked',
     '{"text_chat":true,"voice_call":true,"voice_note":true,"reveal":true,"schedule_date":true,"commit":true}');


-- ------------------------------------------------------------
-- Table: app_config
-- Key-value store for global app settings.
-- ------------------------------------------------------------
CREATE TABLE app_config (
    config_key      VARCHAR(64)  NOT NULL,
    config_value    TEXT         NOT NULL,
    data_type       ENUM('string','integer','float','boolean','json')
                                 NOT NULL DEFAULT 'string',
    description     VARCHAR(255),
    updated_by      VARCHAR(64),
    updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
                                 ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (config_key)
) ENGINE = InnoDB;

INSERT INTO app_config (config_key, config_value, data_type, description) VALUES
('max_active_friends',          '5',   'integer', 'Max simultaneous active friend rooms per user'),
('friend_request_weekly_limit', '15',  'integer', 'Max friend requests sent per 7 days'),
('nickname_cooldown_days',      '30',  'integer', 'Days before nickname can be changed again'),
('request_expiry_days',         '7',   'integer', 'Auto-expire pending requests after N days'),
('message_retention_days',      '90',  'integer', 'Chat message TTL in days'),
('match_score_ttl_hours',       '24',  'integer', 'AI match score cache expiry in hours'),
('re_verify_interval_days',     '180', 'integer', 'Identity re-verification interval'),
('pii_filter_enabled',          'true','boolean', 'Enable PII filter on chat messages'),
('voice_masking_default',       'true','boolean', 'Voice masking ON by default for all calls'),
('max_report_per_week',         '10',  'integer', 'Max reports a user can file per 7 days'),
('suggestion_page_size',        '20',  'integer', 'Number of AI suggestions per fetch');


-- ============================================================
-- REFERENCE / MASTER DATA TABLES
-- ============================================================

-- ------------------------------------------------------------
-- Table: interests
-- Master list of interest tags selectable by users.
-- ------------------------------------------------------------
CREATE TABLE interests (
    interest_id  INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    name         VARCHAR(64)   NOT NULL,
    name_vi      VARCHAR(64)   COMMENT 'Vietnamese display label',
    category     VARCHAR(32)   NOT NULL COMMENT 'sports|arts|tech|food|travel|lifestyle|etc.',
    icon         VARCHAR(128)  COMMENT 'Icon key or emoji code',
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    sort_order   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (interest_id),
    UNIQUE KEY uq_name    (name),
    INDEX idx_category    (category),
    INDEX idx_active_sort (is_active, sort_order)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: value_options
-- Master list of lifestyle/value tags.
-- ------------------------------------------------------------
CREATE TABLE value_options (
    value_key    VARCHAR(32)   NOT NULL COMMENT 'e.g., family_first, career_driven',
    display_label VARCHAR(64)  NOT NULL,
    display_vi   VARCHAR(64),
    category     VARCHAR(32)   NOT NULL DEFAULT 'lifestyle',
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    sort_order   SMALLINT UNSIGNED NOT NULL DEFAULT 0,

    PRIMARY KEY (value_key)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: deal_breaker_options
-- Master list of deal-breaker options.
-- ------------------------------------------------------------
CREATE TABLE deal_breaker_options (
    db_key       VARCHAR(32)   NOT NULL COMMENT 'e.g., smoking, no_kids_ever',
    display_label VARCHAR(64)  NOT NULL,
    display_vi   VARCHAR(64),
    is_active    TINYINT(1)    NOT NULL DEFAULT 1,
    sort_order   SMALLINT UNSIGNED NOT NULL DEFAULT 0,

    PRIMARY KEY (db_key)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: icebreaker_questions
-- Bank of conversation-starter questions for Level 1–2.
-- ------------------------------------------------------------
CREATE TABLE icebreaker_questions (
    question_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
    question_text  TEXT         NOT NULL,
    question_vi    TEXT         COMMENT 'Vietnamese version',
    level_min      TINYINT UNSIGNED NOT NULL DEFAULT 1,
    category       VARCHAR(32)  COMMENT 'values|fun|goals|personality',
    is_active      TINYINT(1)   NOT NULL DEFAULT 1,

    PRIMARY KEY (question_id),
    INDEX idx_level_active (level_min, is_active)
) ENGINE = InnoDB;


-- ============================================================
-- USER PROFILE TABLES
-- ============================================================

-- ------------------------------------------------------------
-- Table: users
-- Core anonymous profile. user_id = user_pseudo_id from identity_zone.
-- NEVER store: real name, email, phone, department, location.
-- ------------------------------------------------------------
CREATE TABLE users (
    user_id              CHAR(36)     NOT NULL COMMENT '= identity_zone.identity_records.user_pseudo_id',
    -- nickname/gender_identity/age_bucket NULLABLE because Gmail-only signup
    -- (PHASE-21) creates the dating_zone row at IdP-callback time, before the
    -- profile-setup wizard has run. Wizard back-fills these. They behave as
    -- "required for matching" but are not part of the auth flow.
    nickname             VARCHAR(32)  DEFAULT NULL,
    nickname_changed_at  DATETIME     DEFAULT NULL COMMENT 'Cooldown tracking',
    avatar_type          ENUM('preset','illustration','custom')
                                      NOT NULL DEFAULT 'preset',
    avatar_key           VARCHAR(128) DEFAULT NULL COMMENT 'Preset ID or storage object key',
    bio                  TEXT,
    goal                 ENUM('friendship','serious','casual_chat','undecided')
                                      NOT NULL DEFAULT 'undecided',
    -- Gender (self-reported during profile setup; was originally HR-sourced)
    gender_identity      ENUM('male','female','non_binary','other')
                                      DEFAULT NULL,
    gender_locked        TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'Legacy HR-lock flag; always 0 under Gmail signup',
    -- Age bucket (self-reported during profile setup)
    age_bucket           ENUM('18-24','25-30','31-35','36-40','41-45','46+')
                                      DEFAULT NULL,
    -- Matching preferences
    looking_for_gender   ENUM('male','female','any','non_binary')
                                      NOT NULL DEFAULT 'any',
    looking_for_age_min  ENUM('18-24','25-30','31-35','36-40','41-45','46+') DEFAULT NULL,
    looking_for_age_max  ENUM('18-24','25-30','31-35','36-40','41-45','46+') DEFAULT NULL,
    -- Account state. 'new' = profile wizard not finished (auth-svc default for
    -- a fresh sign-up). 'active' = wizard done + ready for matching.
    status               ENUM('new','active','partnered','deactivated','suspended','paused')
                                      NOT NULL DEFAULT 'new',
    active_friends_count TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Denormalized; updated by trigger/app',
    vacation_mode        TINYINT(1)   NOT NULL DEFAULT 0,
    vacation_started_at  DATETIME     DEFAULT NULL,
    -- Profile quality
    profile_completeness TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0–100',
    -- Admin flag (v1.1)
    is_admin             TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '1 = platform admin; checked by admin-svc middleware',
    -- Activity
    last_seen_at         DATETIME     DEFAULT NULL,
    created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
                                      ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id),
    UNIQUE KEY uq_nickname             (nickname),
    INDEX idx_status                   (status),
    INDEX idx_matching                 (status, gender_identity, age_bucket, looking_for_gender),
    INDEX idx_last_seen                (last_seen_at),
    INDEX idx_is_admin                 (is_admin)
) ENGINE = InnoDB COMMENT = 'Anonymous user profiles. No PII stored here.';


-- ------------------------------------------------------------
-- Table: user_interests  (M:N)
-- ------------------------------------------------------------
CREATE TABLE user_interests (
    user_id      CHAR(36)      NOT NULL,
    interest_id  INT UNSIGNED  NOT NULL,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, interest_id),
    INDEX idx_interest (interest_id)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: user_values  (M:N)
-- ------------------------------------------------------------
CREATE TABLE user_values (
    user_id      CHAR(36)      NOT NULL,
    value_key    VARCHAR(32)   NOT NULL,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, value_key)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: user_deal_breakers  (M:N)
-- ------------------------------------------------------------
CREATE TABLE user_deal_breakers (
    user_id      CHAR(36)      NOT NULL,
    db_key       VARCHAR(32)   NOT NULL,
    created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, db_key)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: notification_preferences
-- Per-user, per-type notification settings.
-- ------------------------------------------------------------
CREATE TABLE notification_preferences (
    user_id      CHAR(36)      NOT NULL,
    pref_key     VARCHAR(64)   NOT NULL COMMENT 'Mirrors notification type enum',
    push_enabled TINYINT(1)    NOT NULL DEFAULT 1,
    in_app_enabled TINYINT(1)  NOT NULL DEFAULT 1,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
                               ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, pref_key)
) ENGINE = InnoDB;


-- ============================================================
-- MATCHING TABLES
-- ============================================================

-- ------------------------------------------------------------
-- Table: match_scores
-- AI-generated compatibility scores (cache, rebuilt periodically).
-- ------------------------------------------------------------
CREATE TABLE match_scores (
    score_id           CHAR(36)       NOT NULL DEFAULT (UUID()),
    user_id            CHAR(36)       NOT NULL,
    candidate_id       CHAR(36)       NOT NULL,
    score              DECIMAL(5, 4)  NOT NULL COMMENT '0.0000 – 1.0000',
    reasons_json       JSON           COMMENT 'Array of up to 5 human-readable reasons',
    algorithm_version  VARCHAR(16)    NOT NULL DEFAULT 'v1',
    generated_at       DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at         DATETIME       NOT NULL,
    is_dismissed       TINYINT(1)     NOT NULL DEFAULT 0 COMMENT '"Don\'t show me" action',

    PRIMARY KEY (score_id),
    UNIQUE KEY uq_user_candidate (user_id, candidate_id),
    INDEX idx_user_score         (user_id, is_dismissed, score DESC),
    INDEX idx_expires            (expires_at)
) ENGINE = InnoDB COMMENT = 'Cached AI match scores, rebuilt on profile change or TTL expiry.';


-- ------------------------------------------------------------
-- Table: match_feedback
-- Implicit/explicit signals used to retrain the AI model.
-- All anonymous — no cross-reference to real identity.
-- ------------------------------------------------------------
CREATE TABLE match_feedback (
    feedback_id    CHAR(36)      NOT NULL DEFAULT (UUID()),
    user_id        CHAR(36)      NOT NULL,
    candidate_id   CHAR(36)      NOT NULL,
    feedback_type  ENUM(
                     'suggestion_skipped',
                     'suggestion_dismissed',
                     'request_sent',
                     'request_accepted',
                     'request_declined',
                     'room_closed_early',
                     'completed_all_levels'
                   )             NOT NULL,
    level_reached  TINYINT UNSIGNED DEFAULT NULL,
    created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (feedback_id),
    INDEX idx_user      (user_id),
    INDEX idx_candidate (candidate_id)
) ENGINE = InnoDB COMMENT = 'Feedback signals for AI matching improvement.';


-- ============================================================
-- FRIEND REQUEST & ROOM TABLES
-- ============================================================

-- ------------------------------------------------------------
-- Table: friend_requests
-- A user initiates a "Request làm quen" to another.
-- ------------------------------------------------------------
CREATE TABLE friend_requests (
    request_id      CHAR(36)  NOT NULL DEFAULT (UUID()),
    sender_id       CHAR(36)  NOT NULL,
    receiver_id     CHAR(36)  NOT NULL,
    -- Short intro message (PII-filtered by API before storage)
    intro_message   TEXT,
    status          ENUM('pending','accepted','declined','cancelled','expired')
                              NOT NULL DEFAULT 'pending',
    dont_suggest_again TINYINT(1) NOT NULL DEFAULT 0,
    created_at      DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP,
    expires_at      DATETIME  NOT NULL COMMENT 'Auto-set to created_at + app_config.request_expiry_days',

    PRIMARY KEY (request_id),
    -- Only one active request between the same pair at a time
    UNIQUE KEY uq_sender_receiver (sender_id, receiver_id),
    INDEX idx_sender           (sender_id, status),
    INDEX idx_receiver         (receiver_id, status),
    INDEX idx_expires          (expires_at, status)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: friend_rooms
-- Created when a request is accepted. Tracks level progression.
-- ------------------------------------------------------------
CREATE TABLE friend_rooms (
    room_id           CHAR(36)      NOT NULL DEFAULT (UUID()),
    -- Store lower UUID first for deduplication consistency
    user_a_id         CHAR(36)      NOT NULL,
    user_b_id         CHAR(36)      NOT NULL,
    request_id        CHAR(36)      NOT NULL,
    current_level     TINYINT UNSIGNED NOT NULL DEFAULT 1,
    status            ENUM('active','closed','committed')
                                    NOT NULL DEFAULT 'active',
    level_started_at  DATETIME      NOT NULL COMMENT 'When current level began',
    level_eligible_at DATETIME      NOT NULL COMMENT 'Earliest datetime vote can be submitted',
    created_at        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at         DATETIME      DEFAULT NULL,
    close_reason      ENUM(
                        'vote_stop',
                        'block',
                        'report',
                        'commit',
                        'account_deactivated',
                        'admin',
                        'expired_inactivity'
                      )             DEFAULT NULL,
    updated_at        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (room_id),
    UNIQUE KEY uq_users          (user_a_id, user_b_id),
    INDEX idx_user_a             (user_a_id, status),
    INDEX idx_user_b             (user_b_id, status),
    INDEX idx_eligible_active    (level_eligible_at, status),
    CONSTRAINT fk_room_request   FOREIGN KEY (request_id)
        REFERENCES friend_requests (request_id) ON DELETE RESTRICT
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: level_history
-- Immutable record of each level's start, end, and outcome.
-- ------------------------------------------------------------
CREATE TABLE level_history (
    history_id   CHAR(36)         NOT NULL DEFAULT (UUID()),
    room_id      CHAR(36)         NOT NULL,
    level        TINYINT UNSIGNED NOT NULL,
    started_at   DATETIME         NOT NULL,
    ended_at     DATETIME         DEFAULT NULL,
    outcome      ENUM('progressed','stopped','active')
                                  NOT NULL DEFAULT 'active',

    PRIMARY KEY (history_id),
    INDEX idx_room_level (room_id, level)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: level_votes
-- One vote per user per level. Private — not shown to partner.
-- ------------------------------------------------------------
CREATE TABLE level_votes (
    vote_id                  CHAR(36)         NOT NULL DEFAULT (UUID()),
    room_id                  CHAR(36)         NOT NULL,
    voter_id                 CHAR(36)         NOT NULL,
    from_level               TINYINT UNSIGNED NOT NULL,
    vote                     ENUM('continue','stop') NOT NULL,
    -- Private compatibility assessment
    compatibility_rating     TINYINT UNSIGNED DEFAULT NULL COMMENT '1–5',
    private_notes            TEXT             DEFAULT NULL,
    -- Checklist (optional)
    chk_respectful           TINYINT(1)       DEFAULT NULL,
    chk_communication        TINYINT(1)       DEFAULT NULL,
    chk_compatible           TINYINT(1)       DEFAULT NULL,
    chk_shared_values        TINYINT(1)       DEFAULT NULL,
    chk_trust_building       TINYINT(1)       DEFAULT NULL,
    created_at               DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (vote_id),
    -- Only one vote per user per level per room
    UNIQUE KEY uq_room_voter_level (room_id, voter_id, from_level),
    INDEX idx_room    (room_id),
    INDEX idx_voter   (voter_id)
) ENGINE = InnoDB COMMENT = 'Level-up votes. Private to voter; used only for AI feedback.';


-- ============================================================
-- COMMUNICATION TABLES
-- ============================================================

-- ------------------------------------------------------------
-- Table: messages
-- Chat messages. Content is encrypted at rest.
-- Admin has NO interface to read content.
-- ------------------------------------------------------------
CREATE TABLE messages (
    message_id      CHAR(36)      NOT NULL DEFAULT (UUID()),
    room_id         CHAR(36)      NOT NULL,
    sender_id       CHAR(36)      NOT NULL,
    -- AES-GCM encrypted content (server-side key, per-room key rotation planned)
    content         VARBINARY(8192) NOT NULL,
    content_type    ENUM('text','system','voice_note','icebreaker_answer','sticker')
                                  NOT NULL DEFAULT 'text',
    -- PII filter result
    is_pii_flagged  TINYINT(1)    NOT NULL DEFAULT 0,
    pii_flag_type   VARCHAR(64)   DEFAULT NULL COMMENT 'phone|email|link|address|social_handle',
    -- State
    is_deleted      TINYINT(1)    NOT NULL DEFAULT 0,
    deleted_at      DATETIME      DEFAULT NULL,
    deleted_by      ENUM('sender','admin','system') DEFAULT NULL,
    -- Threading
    reply_to_id     CHAR(36)      DEFAULT NULL,
    -- Timestamps
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at      DATETIME      DEFAULT NULL COMMENT 'Set to created_at + retention_days',

    PRIMARY KEY (message_id),
    INDEX idx_room_timeline  (room_id, created_at),
    INDEX idx_sender         (sender_id),
    INDEX idx_expires        (expires_at),
    INDEX idx_pii_flagged    (is_pii_flagged)
) ENGINE = InnoDB COMMENT = 'Encrypted chat messages. No admin read interface.';


-- ------------------------------------------------------------
-- Table: voice_sessions
-- Tracks voice calls (no audio stored).
-- ------------------------------------------------------------
CREATE TABLE voice_sessions (
    session_id           CHAR(36)  NOT NULL DEFAULT (UUID()),
    room_id              CHAR(36)  NOT NULL,
    initiated_by         CHAR(36)  NOT NULL,
    status               ENUM('ringing','active','ended','declined','missed','cancelled')
                                   NOT NULL DEFAULT 'ringing',
    voice_masking_enabled TINYINT(1) NOT NULL DEFAULT 1,
    pitch_shift_semitones TINYINT   NOT NULL DEFAULT 0 COMMENT '-5 to +5',
    noise_injection_level TINYINT UNSIGNED NOT NULL DEFAULT 2 COMMENT '0 = off, 1–5',
    started_at           DATETIME  DEFAULT NULL,
    ended_at             DATETIME  DEFAULT NULL,
    duration_seconds     INT UNSIGNED DEFAULT 0,
    end_reason           ENUM('normal','declined','timeout','network_error','blocked')
                                   DEFAULT NULL,
    created_at           DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (session_id),
    INDEX idx_room        (room_id),
    INDEX idx_initiated   (initiated_by),
    INDEX idx_created_at  (created_at)
) ENGINE = InnoDB COMMENT = 'Voice call session metadata. No audio recorded.';


-- ============================================================
-- LEVEL 5 — REVEAL / DATE / COMMIT
-- ============================================================

-- ------------------------------------------------------------
-- Table: level5_actions
-- Tracks mutual-consent reveal, date scheduling, and commit.
-- All require 2-way acceptance.
-- ------------------------------------------------------------
CREATE TABLE level5_actions (
    action_id        CHAR(36)   NOT NULL DEFAULT (UUID()),
    room_id          CHAR(36)   NOT NULL,
    requester_id     CHAR(36)   NOT NULL,
    action_type      ENUM('keep_private','mutual_reveal','schedule_date','commit')
                                NOT NULL,
    status           ENUM('pending','accepted','declined','cancelled','expired')
                                NOT NULL DEFAULT 'pending',
    optional_message TEXT       DEFAULT NULL,
    -- For schedule_date: suggested date details (anonymous, no real names/places)
    date_suggestion_json JSON   DEFAULT NULL
                                COMMENT 'e.g., {"venue_type":"public_cafe","time_slot":"weekend_afternoon"}',
    -- Reveal content (populated after mutual accept)
    reveal_data_json JSON       DEFAULT NULL
                                COMMENT 'Gradual reveal fields agreed by both parties',
    created_at       DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at     DATETIME   DEFAULT NULL,
    expires_at       DATETIME   DEFAULT NULL,

    PRIMARY KEY (action_id),
    INDEX idx_room         (room_id, action_type),
    INDEX idx_requester    (requester_id),
    INDEX idx_status       (status, expires_at)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: partnerships
-- Created when both users Commit at Level 5.
-- Both user slots are UNIQUE — one partnership per person.
-- ------------------------------------------------------------
CREATE TABLE partnerships (
    partnership_id  CHAR(36)  NOT NULL DEFAULT (UUID()),
    user_a_id       CHAR(36)  NOT NULL,
    user_b_id       CHAR(36)  NOT NULL,
    origin_room_id  CHAR(36)  NOT NULL,
    l5_action_id    CHAR(36)  NOT NULL,
    committed_at    DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status          ENUM('active','dissolved') NOT NULL DEFAULT 'active',
    dissolved_at    DATETIME  DEFAULT NULL,
    dissolved_reason ENUM('mutual','one_sided','admin','deactivated') DEFAULT NULL,

    PRIMARY KEY (partnership_id),
    UNIQUE KEY uq_user_a       (user_a_id),
    UNIQUE KEY uq_user_b       (user_b_id),
    INDEX idx_origin_room      (origin_room_id)
) ENGINE = InnoDB COMMENT = 'Active committed partnerships. One partner per user at a time.';


-- ============================================================
-- SAFETY & MODERATION TABLES
-- ============================================================

-- ------------------------------------------------------------
-- Table: blocks
-- Permanent block. Prevents future matching and messaging.
-- ------------------------------------------------------------
CREATE TABLE blocks (
    block_id     CHAR(36)  NOT NULL DEFAULT (UUID()),
    blocker_id   CHAR(36)  NOT NULL,
    blocked_id   CHAR(36)  NOT NULL,
    source       ENUM('manual','post_report','admin') NOT NULL DEFAULT 'manual',
    created_at   DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (block_id),
    UNIQUE KEY uq_block_pair  (blocker_id, blocked_id),
    INDEX idx_blocker         (blocker_id),
    INDEX idx_blocked         (blocked_id)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: reports
-- User-submitted reports of violations.
-- ------------------------------------------------------------
CREATE TABLE reports (
    report_id        CHAR(36)  NOT NULL DEFAULT (UUID()),
    reporter_id      CHAR(36)  NOT NULL,
    reported_id      CHAR(36)  NOT NULL,
    room_id          CHAR(36)  DEFAULT NULL COMMENT 'Context room (optional)',
    message_id       CHAR(36)  DEFAULT NULL COMMENT 'Specific message reported (optional)',
    reason           ENUM(
                       'harassment',
                       'spam',
                       'pii_exposure_attempt',
                       'identity_reveal_attempt',
                       'inappropriate_content',
                       'fake_profile',
                       'other'
                     )         NOT NULL,
    description      TEXT      DEFAULT NULL,
    status           ENUM('pending','under_review','resolved','dismissed')
                               NOT NULL DEFAULT 'pending',
    reviewed_by      VARCHAR(64) DEFAULT NULL COMMENT 'Admin role ID, not personal identity',
    admin_notes      TEXT      DEFAULT NULL,
    created_at       DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at      DATETIME  DEFAULT NULL,

    PRIMARY KEY (report_id),
    INDEX idx_reporter        (reporter_id),
    INDEX idx_reported_status (reported_id, status),
    INDEX idx_status_created  (status, created_at)
) ENGINE = InnoDB;


-- ------------------------------------------------------------
-- Table: user_strikes
-- Moderation actions: warnings → strikes → bans.
-- ------------------------------------------------------------
CREATE TABLE user_strikes (
    strike_id   CHAR(36)    NOT NULL DEFAULT (UUID()),
    user_id     CHAR(36)    NOT NULL,
    report_id   CHAR(36)    DEFAULT NULL,
    severity    ENUM('warning','strike_1','strike_2','temp_ban','permanent_ban')
                            NOT NULL,
    reason      TEXT        NOT NULL,
    issued_by   VARCHAR(64) COMMENT 'Admin role identifier',
    feature_restrictions_json JSON COMMENT 'e.g., {"voice_call":false,"new_requests":false}',
    created_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at  DATETIME    DEFAULT NULL COMMENT 'NULL = permanent',
    is_active   TINYINT(1)  NOT NULL DEFAULT 1,

    PRIMARY KEY (strike_id),
    INDEX idx_user_active  (user_id, is_active),
    INDEX idx_expires      (expires_at)
) ENGINE = InnoDB;


-- ============================================================
-- NOTIFICATIONS TABLE
-- ============================================================

CREATE TABLE notifications (
    notification_id  CHAR(36)   NOT NULL DEFAULT (UUID()),
    user_id          CHAR(36)   NOT NULL,
    type             ENUM(
                       'friend_request_received',
                       'friend_request_accepted',
                       'friend_request_declined',
                       'level_vote_ready',
                       'level_progressed',
                       'level_stopped',
                       'room_closed',
                       'new_message',
                       'voice_call_incoming',
                       'commit_request',
                       'commit_accepted',
                       'reveal_request',
                       'reveal_accepted',
                       'partner_unavailable',       -- neutral: "this person is no longer available"
                       'schedule_date_request',
                       're_verify_due',
                       'account_warning',
                       'account_suspended',
                       'system'
                     )          NOT NULL,
    title            VARCHAR(128) NOT NULL,
    body             TEXT        NOT NULL,
    data_json        JSON        DEFAULT NULL COMMENT 'room_id, action_id, etc.',
    is_read          TINYINT(1)  NOT NULL DEFAULT 0,
    created_at       DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at          DATETIME    DEFAULT NULL,
    expires_at       DATETIME    DEFAULT NULL,

    PRIMARY KEY (notification_id),
    INDEX idx_user_unread  (user_id, is_read, created_at DESC),
    INDEX idx_expires      (expires_at)
) ENGINE = InnoDB;


-- ============================================================
-- RATE LIMITING
-- ============================================================

CREATE TABLE rate_limit_buckets (
    user_id       CHAR(36)     NOT NULL,
    action_type   VARCHAR(32)  NOT NULL COMMENT 'friend_request|report|message|voice_call',
    window_start  DATETIME     NOT NULL COMMENT 'Start of the current time window',
    count         SMALLINT UNSIGNED NOT NULL DEFAULT 0,

    PRIMARY KEY (user_id, action_type, window_start),
    INDEX idx_window (window_start)
) ENGINE = InnoDB COMMENT = 'Sliding-window rate limiting. Old rows pruned by scheduled job.';


-- ============================================================
-- USER STATUS LOG
-- ============================================================

CREATE TABLE user_status_log (
    log_id        CHAR(36)    NOT NULL DEFAULT (UUID()),
    user_id       CHAR(36)    NOT NULL,
    old_status    VARCHAR(32) DEFAULT NULL,
    new_status    VARCHAR(32) NOT NULL,
    reason        VARCHAR(128) DEFAULT NULL,
    changed_by    ENUM('user','system','admin') NOT NULL DEFAULT 'user',
    created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (log_id),
    INDEX idx_user_time (user_id, created_at)
) ENGINE = InnoDB;


-- ============================================================
-- AUDIT LOG (Security — Append Only)
-- ============================================================

CREATE TABLE audit_logs (
    log_id        CHAR(36)    NOT NULL DEFAULT (UUID()),
    actor_type    ENUM('user','admin','system') NOT NULL,
    actor_id      VARCHAR(64) NOT NULL COMMENT 'pseudo_id or admin role ID',
    action        VARCHAR(64) NOT NULL COMMENT 'e.g., profile_update, room_close, admin_view_report',
    entity_type   VARCHAR(32) NOT NULL COMMENT 'user|room|message|report|partnership',
    entity_id     VARCHAR(64) DEFAULT NULL,
    metadata_json JSON        DEFAULT NULL COMMENT 'Non-PII context',
    ip_hash       VARCHAR(64) DEFAULT NULL COMMENT 'HMAC of IP — not raw IP',
    created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (log_id),
    INDEX idx_actor         (actor_type, actor_id),
    INDEX idx_entity        (entity_type, entity_id),
    INDEX idx_created_at    (created_at)
) ENGINE = InnoDB COMMENT = 'Security audit trail. Append-only — no UPDATE/DELETE privilege granted.';


-- ============================================================
-- FOREIGN KEY CONSTRAINTS
-- (Applied after all tables are created)
-- ============================================================

ALTER TABLE user_interests
    ADD CONSTRAINT fk_ui_user     FOREIGN KEY (user_id)     REFERENCES users (user_id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_ui_interest FOREIGN KEY (interest_id) REFERENCES interests (interest_id);

ALTER TABLE user_values
    ADD CONSTRAINT fk_uv_user  FOREIGN KEY (user_id)  REFERENCES users (user_id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_uv_value FOREIGN KEY (value_key) REFERENCES value_options (value_key);

ALTER TABLE user_deal_breakers
    ADD CONSTRAINT fk_udb_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_udb_db   FOREIGN KEY (db_key)  REFERENCES deal_breaker_options (db_key);

ALTER TABLE notification_preferences
    ADD CONSTRAINT fk_np_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE;

ALTER TABLE match_scores
    ADD CONSTRAINT fk_ms_user      FOREIGN KEY (user_id)      REFERENCES users (user_id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_ms_candidate FOREIGN KEY (candidate_id) REFERENCES users (user_id) ON DELETE CASCADE;

ALTER TABLE match_feedback
    ADD CONSTRAINT fk_mf_user      FOREIGN KEY (user_id)      REFERENCES users (user_id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_mf_candidate FOREIGN KEY (candidate_id) REFERENCES users (user_id) ON DELETE CASCADE;

ALTER TABLE friend_requests
    ADD CONSTRAINT fk_fr_sender   FOREIGN KEY (sender_id)   REFERENCES users (user_id),
    ADD CONSTRAINT fk_fr_receiver FOREIGN KEY (receiver_id) REFERENCES users (user_id);

ALTER TABLE friend_rooms
    ADD CONSTRAINT fk_ro_user_a FOREIGN KEY (user_a_id)   REFERENCES users (user_id),
    ADD CONSTRAINT fk_ro_user_b FOREIGN KEY (user_b_id)   REFERENCES users (user_id),
    ADD CONSTRAINT fk_ro_level  FOREIGN KEY (current_level) REFERENCES level_config (level);

ALTER TABLE level_history
    ADD CONSTRAINT fk_lh_room  FOREIGN KEY (room_id) REFERENCES friend_rooms (room_id) ON DELETE CASCADE;

ALTER TABLE level_votes
    ADD CONSTRAINT fk_lv_room  FOREIGN KEY (room_id)   REFERENCES friend_rooms (room_id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_lv_voter FOREIGN KEY (voter_id)  REFERENCES users (user_id);

ALTER TABLE messages
    ADD CONSTRAINT fk_msg_room   FOREIGN KEY (room_id)   REFERENCES friend_rooms (room_id),
    ADD CONSTRAINT fk_msg_sender FOREIGN KEY (sender_id) REFERENCES users (user_id);

ALTER TABLE voice_sessions
    ADD CONSTRAINT fk_vs_room      FOREIGN KEY (room_id)      REFERENCES friend_rooms (room_id),
    ADD CONSTRAINT fk_vs_initiator FOREIGN KEY (initiated_by) REFERENCES users (user_id);

ALTER TABLE level5_actions
    ADD CONSTRAINT fk_l5_room      FOREIGN KEY (room_id)      REFERENCES friend_rooms (room_id),
    ADD CONSTRAINT fk_l5_requester FOREIGN KEY (requester_id) REFERENCES users (user_id);

ALTER TABLE partnerships
    ADD CONSTRAINT fk_ps_user_a    FOREIGN KEY (user_a_id)       REFERENCES users (user_id),
    ADD CONSTRAINT fk_ps_user_b    FOREIGN KEY (user_b_id)       REFERENCES users (user_id),
    ADD CONSTRAINT fk_ps_room      FOREIGN KEY (origin_room_id)  REFERENCES friend_rooms (room_id),
    ADD CONSTRAINT fk_ps_action    FOREIGN KEY (l5_action_id)    REFERENCES level5_actions (action_id);

ALTER TABLE blocks
    ADD CONSTRAINT fk_bl_blocker FOREIGN KEY (blocker_id) REFERENCES users (user_id),
    ADD CONSTRAINT fk_bl_blocked FOREIGN KEY (blocked_id) REFERENCES users (user_id);

ALTER TABLE reports
    ADD CONSTRAINT fk_rp_reporter FOREIGN KEY (reporter_id) REFERENCES users (user_id),
    ADD CONSTRAINT fk_rp_reported FOREIGN KEY (reported_id) REFERENCES users (user_id);

ALTER TABLE user_strikes
    ADD CONSTRAINT fk_sk_user   FOREIGN KEY (user_id)   REFERENCES users (user_id);

ALTER TABLE notifications
    ADD CONSTRAINT fk_nt_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE;

ALTER TABLE user_status_log
    ADD CONSTRAINT fk_sl_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE;


-- ============================================================
-- USEFUL VIEWS
-- ============================================================

-- Active friend count per user (for validation)
CREATE OR REPLACE VIEW v_active_friend_counts AS
SELECT
    u.user_id,
    COUNT(r.room_id) AS active_count
FROM users u
LEFT JOIN friend_rooms r
    ON (r.user_a_id = u.user_id OR r.user_b_id = u.user_id)
   AND r.status = 'active'
GROUP BY u.user_id;


-- Rooms where both votes are submitted and eligible to progress
CREATE OR REPLACE VIEW v_rooms_ready_to_progress AS
SELECT
    r.room_id,
    r.current_level,
    r.user_a_id,
    r.user_b_id,
    va.vote AS vote_a,
    vb.vote AS vote_b,
    CASE WHEN va.vote = 'continue' AND vb.vote = 'continue' THEN 'progress'
         ELSE 'stop'
    END AS outcome
FROM friend_rooms r
JOIN level_votes va ON va.room_id = r.room_id AND va.voter_id = r.user_a_id AND va.from_level = r.current_level
JOIN level_votes vb ON vb.room_id = r.room_id AND vb.voter_id = r.user_b_id AND vb.from_level = r.current_level
WHERE r.status = 'active'
  AND r.current_level < 5;


-- ============================================================
-- PHASE-19-sec: GRANTS (apply at deploy time; idempotent re-runs OK)
-- App role only INSERTs into audit_logs + verification_audit; no UPDATE/DELETE.
-- Admin role can SELECT (read) but never write/delete. Run by DBA after createUsers.
-- ============================================================

-- Example: replace 'pld_app' / 'pld_admin' / 'pld_identity' with real role names.

-- App service role (room-svc, admin-svc when writing audit entries):
-- GRANT SELECT, INSERT ON dating_zone.audit_logs        TO 'pld_app'@'%';
-- GRANT SELECT, INSERT ON identity_zone.verification_audit TO 'pld_identity'@'%';

-- Admin role (admin-svc when reading for SCR-45):
-- GRANT SELECT ON dating_zone.audit_logs TO 'pld_admin'@'%';

-- Explicit denial — DO NOT grant UPDATE/DELETE on these tables to any role.
-- MySQL grants are positive-only; the absence of UPDATE/DELETE is the safeguard.

-- Identity-zone isolation: admin role MUST NOT have any privilege on identity_zone.
-- REVOKE ALL PRIVILEGES ON identity_zone.* FROM 'pld_admin'@'%';

-- ============================================================
-- END OF SCHEMA
-- ============================================================
