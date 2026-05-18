# Database Migrations Guide

This guide covers how to safely modify the PLD database schema without losing data or breaking running services.

## Overview

The PLD database uses two isolated PostgreSQL schemas:
- **identity_zone** — PII vault (email fingerprints, verification status)
- **dating_zone** — Fully anonymous operational data (profiles, messages, rooms)

All migrations follow a **backward-compatible** pattern to minimize downtime during deployment.

## Migration Naming Convention

```
migrations/
├── 001_initial_schema.sql
├── 002_add_user_status.sql
├── 003_create_friend_requests_table.sql
├── 004_add_unique_index_emails.sql
└── README.md
```

**Format:** `NNN_description.sql`
- **NNN** = 3-digit sequence number (001, 002, etc.)
- **description** = What the migration does (snake_case, max 50 chars)

## How to Create a Migration

### 1. Simple Column Addition

**File:** `migrations/005_add_vacation_mode_column.sql`

```sql
-- Migration: Add vacation_mode flag to users
-- Author: Your Name
-- Date: 2026-05-18
-- Backward compatible: YES (defaults to false)

-- Add column with default
ALTER TABLE users ADD COLUMN vacation_mode BOOLEAN DEFAULT FALSE;

-- Create index for filtering
CREATE INDEX idx_vacation_mode ON users(vacation_mode) WHERE vacation_mode = TRUE;

-- Verify
SELECT COUNT(*) FROM users WHERE vacation_mode = TRUE;
```

**Why this is safe:**
- ✓ Backward compatible (existing code doesn't know about column, still works)
- ✓ Default value prevents NULL errors
- ✓ Index improves query performance for future code
- ✓ Readable comment explains intent

### 2. Adding a New Table

**File:** `migrations/006_create_partnerships_table.sql`

```sql
-- Migration: Create partnerships tracking table
-- Author: Your Name
-- Date: 2026-05-18

-- Partnerships table (tracks couple status)
CREATE TABLE partnerships (
    partnership_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_a_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    user_b_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'proposed',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    -- Constraint: prevent self-partnerships and duplicates
    CONSTRAINT no_self_partnership CHECK (user_a_id <> user_b_id),
    CONSTRAINT unique_partnership UNIQUE (LEAST(user_a_id, user_b_id), GREATEST(user_a_id, user_b_id))
);

-- Create indexes for fast lookups
CREATE INDEX idx_partnerships_user_a ON partnerships(user_a_id);
CREATE INDEX idx_partnerships_user_b ON partnerships(user_b_id);
CREATE INDEX idx_partnerships_status ON partnerships(status);

-- Add triggers for updated_at
CREATE TRIGGER update_partnerships_updated_at
BEFORE UPDATE ON partnerships
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();

-- Verify table created
\dt partnerships
```

**Why this pattern:**
- ✓ UUID primary key (distributed, no ID collisions)
- ✓ Foreign keys with ON DELETE CASCADE (referential integrity)
- ✓ Check constraints (business logic in DB)
- ✓ Multiple indexes (fast queries)
- ✓ Updated_at trigger (audit trail)

### 3. Renaming a Column (Zero-Downtime)

**Problem:** Old code expects `profile_status`, new code expects `user_status`. Need to support both during deployment.

**File:** `migrations/007_rename_profile_status_to_user_status.sql`

```sql
-- Migration: Rename profile_status to user_status
-- Author: Your Name
-- Date: 2026-05-18
-- Strategy: Add new column, copy data, deprecate old

-- Step 1: Create new column with same data
ALTER TABLE users ADD COLUMN user_status VARCHAR(50);

-- Step 2: Copy data from old column
UPDATE users SET user_status = profile_status WHERE profile_status IS NOT NULL;

-- Step 3: Keep old column (don't drop yet!) for backward compatibility
-- Old code still works, new code uses user_status
-- Drop will happen in migration #008 after 2-3 deployments

-- Step 4: Create index on new column
CREATE INDEX idx_user_status ON users(user_status);

-- Verify data copied correctly
SELECT COUNT(*) WHERE user_status IS NULL AND profile_status IS NOT NULL FROM users;
-- Should return 0
```

**Deployment timeline:**
1. **Deploy 1 (this migration):** Add new column, old code still works
2. **Deploy 2:** Update code to use new column (old column unused)
3. **Deploy 3:** Migration #008 drops old column

**Why staged approach:**
- ✓ If Deploy 1 fails, no data loss (old column still exists)
- ✓ If Deploy 2 has bugs, can quickly rollback (both columns exist)
- ✓ Safe for running systems (no locking/downtime)

### 4. Adding a Unique Constraint

**File:** `migrations/008_add_unique_email_fingerprints.sql`

```sql
-- Migration: Add unique constraint to email fingerprints
-- Author: Your Name
-- Date: 2026-05-18
-- Strategy: Check for duplicates first, then add constraint

-- Step 1: Find duplicates (if any)
WITH duplicates AS (
    SELECT email_fingerprint, COUNT(*) as count
    FROM identity_records
    GROUP BY email_fingerprint
    HAVING COUNT(*) > 1
)
SELECT * FROM duplicates;

-- Step 2: If duplicates exist, handle them:
-- Option A: Delete duplicates (keep most recent)
DELETE FROM identity_records ir1
WHERE ir1.ctid < (
    SELECT ir2.ctid FROM identity_records ir2
    WHERE ir1.email_fingerprint = ir2.email_fingerprint
    ORDER BY ir2.created_at DESC LIMIT 1
);

-- Step 3: Add the unique constraint
ALTER TABLE identity_records
ADD CONSTRAINT unique_email_fingerprint UNIQUE (email_fingerprint);

-- Verify
SELECT COUNT(*) FROM identity_records;
SELECT COUNT(DISTINCT email_fingerprint) FROM identity_records;
-- Both should return same number
```

### 5. Safe Index Creation

**File:** `migrations/009_optimize_message_queries.sql`

```sql
-- Migration: Optimize message table queries
-- Author: Your Name
-- Date: 2026-05-18
-- Impact: Slightly slower writes, much faster reads

-- Create index concurrently (doesn't lock table)
CREATE INDEX CONCURRENTLY idx_messages_room_created
ON messages(room_id, created_at DESC)
WHERE is_deleted = FALSE;

-- Partial index: only active messages
-- Benefit: Smaller index, faster queries
-- Query planner uses this for: WHERE room_id = $1 AND is_deleted = FALSE

-- Verify index was created
\d messages
```

## How to Run Migrations

### Local Development

```bash
# From project root
cd src/backend

# Run single migration
psql -U postgres -d dating_zone -f migrations/005_add_vacation_mode_column.sql

# Run all pending migrations (in order)
for file in migrations/*.sql; do
    echo "Running $file..."
    psql -U postgres -d dating_zone -f "$file"
done

# Verify schema
psql -U postgres -d dating_zone -c "\dt"
```

### VPS Deployment

```bash
# SSH into VPS
ssh user@dating.level-up.dev

# Navigate to app
cd /opt/apps/pld

# Run migrations
docker exec pld-postgres psql -U postgres -d dating_zone -f /migrations/005_add_vacation_mode_column.sql

# Verify
docker exec pld-postgres psql -U postgres -d dating_zone -c "SELECT * FROM information_schema.columns WHERE table_name = 'users';"
```

### Docker Compose Integration

Add to `docker-compose.yml`:

```yaml
postgres:
  image: postgres:15
  volumes:
    - ./migrations:/docker-entrypoint-initdb.d
    - postgres_data:/var/lib/postgresql/data
  # Migrations run automatically on first start
```

## Rollback Strategy

### Scenario: Migration has bug

**Step 1:** Stop the service
```bash
docker-compose down
```

**Step 2:** Create rollback migration

**File:** `migrations/010_rollback_migration_009.sql`

```sql
-- Migration: Rollback from migration #009
-- Author: Your Name
-- Date: 2026-05-18

-- Drop the problematic index
DROP INDEX IF EXISTS idx_messages_room_created;

-- If column was added, drop it:
-- ALTER TABLE messages DROP COLUMN bad_column;

-- Verify rollback
\d messages
```

**Step 3:** Run rollback

```bash
psql -U postgres -d dating_zone -f migrations/010_rollback_migration_009.sql
```

**Step 4:** Restart services
```bash
docker-compose up -d
```

### Scenario: Need to revert to previous version

```bash
# Check git history
git log --oneline migrations/

# Revert migrations
git revert <commit-hash>

# Apply rollback migrations
psql -U postgres -d dating_zone -f migrations/rollback_*.sql
```

## Best Practices

### ✓ DO

- ✓ Test migrations locally first
- ✓ Write migrations as idempotent (safe to run multiple times)
- ✓ Include comments explaining WHY the change
- ✓ Create indexes for foreign keys and frequently filtered columns
- ✓ Use CHECK constraints for business logic
- ✓ Add triggers for audit columns (created_at, updated_at)
- ✓ Verify data after migration (SELECT COUNT, etc.)
- ✓ Run migrations in sequence (never skip)

### ✗ DON'T

- ✗ Don't use IF NOT EXISTS for critical tables (hard to debug if migration partially runs)
- ✗ Don't drop columns immediately (stage drops across multiple deployments)
- ✗ Don't change constraints without plan for existing data
- ✗ Don't add NOT NULL columns without default (will fail for existing rows)
- ✗ Don't block tables with exclusive locks in production
- ✗ Don't rename tables/columns without supporting both names during transition
- ✗ Don't forget to create indexes on foreign keys (kills JOIN performance)

## Common Patterns

### Template: Add a nullable column

```sql
ALTER TABLE table_name ADD COLUMN column_name VARCHAR(255) DEFAULT NULL;
```

### Template: Add a required column with computed value

```sql
ALTER TABLE table_name ADD COLUMN new_id UUID;
UPDATE table_name SET new_id = gen_random_uuid();
ALTER TABLE table_name ALTER COLUMN new_id SET NOT NULL;
```

### Template: Add created_at / updated_at timestamps

```sql
ALTER TABLE table_name ADD COLUMN created_at TIMESTAMP DEFAULT NOW();
ALTER TABLE table_name ADD COLUMN updated_at TIMESTAMP DEFAULT NOW();

CREATE TRIGGER update_table_name_updated_at
BEFORE UPDATE ON table_name
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();
```

### Template: Create audit table

```sql
CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    table_name VARCHAR(255),
    operation VARCHAR(10),
    user_id UUID,
    old_values JSONB,
    new_values JSONB,
    timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_audit_table_timestamp ON audit_log(table_name, timestamp DESC);
```

## Troubleshooting

### Issue: Migration locks table for too long

**Symptom:** Production queries timing out during migration

**Solution:** Use CONCURRENTLY for indexes
```sql
CREATE INDEX CONCURRENTLY idx_name ON table(column);
```

### Issue: Migration fails with "duplicate key value"

**Symptom:** ADD UNIQUE CONSTRAINT fails

**Solution:** Check for duplicates first
```sql
SELECT column, COUNT(*) FROM table GROUP BY column HAVING COUNT(*) > 1;
-- Delete duplicates or handle in business logic
```

### Issue: Foreign key constraint fails

**Symptom:** ALTER TABLE fails with constraint violation

**Solution:** Check for orphaned rows
```sql
SELECT * FROM child_table
WHERE parent_id NOT IN (SELECT id FROM parent_table);
```

## Performance Considerations

| Operation | Impact | Solution |
|-----------|--------|----------|
| Add NOT NULL column | ⚠️ Rewrites table | Use DEFAULT value |
| Drop column | ⚠️ Rewrites table | Stage across releases |
| Add constraint | ⚠️ Validates all rows | Stage as VALIDATE CONSTRAINT |
| Create index | ✓ Safe (CONCURRENTLY) | Use CONCURRENTLY |
| Rename column | ⚠️ Breaks code | Add new, deprecate old |
| Add computed column | ✓ Usually safe | Test with large tables |

## Further Reading

- [PostgreSQL Migrations Best Practices](https://wiki.postgresql.org/wiki/Safely_renaming_tables)
- [PLD Complete Reference](/docs/PLD-Complete-Reference.html#database)
- [Schema Versioning Patterns](https://databasemonthly.com/zero-downtime-migrations/)
