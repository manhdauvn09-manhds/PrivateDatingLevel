# Error Codes & Troubleshooting Guide

This document catalogs all error codes returned by PLD API endpoints and provides troubleshooting steps.

## Error Response Format

All API errors follow this format:

```json
{
  "error": "error_code",
  "message": "Human-readable description",
  "details": {
    "field": "specific error context"
  }
}
```

**Example:**
```json
{
  "error": "invalid_email",
  "message": "SSO returned an invalid email",
  "details": {
    "email": "not-a-valid-email"
  }
}
```

## HTTP Status Codes

| Code | Meaning | When to Check |
|------|---------|---------------|
| 400 | Bad Request | Request format invalid, missing required fields |
| 401 | Unauthorized | Missing/invalid authentication token |
| 403 | Forbidden | Authenticated, but not authorized for this resource |
| 404 | Not Found | Resource doesn't exist or endpoint misspelled |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Server crashed or unhandled exception |
| 502 | Bad Gateway | Service unreachable (nginx → backend broken) |
| 503 | Service Unavailable | Service crashed or database down |

## Authentication Errors (401/403)

### `no_session`
- **HTTP:** 401
- **Cause:** Missing or invalid session cookie (`pld_session`)
- **Solution:**
  1. Check browser cookies: DevTools → Application → Cookies
  2. Verify pld_session exists and is not expired
  3. Try logging out and logging back in
  4. Clear browser cache and try again

### `invalid_token`
- **HTTP:** 401
- **Cause:** JWT token is malformed or signature doesn't match
- **Root Cause:** Token signed with wrong key or tampered with
- **Solution:**
  1. Verify JWT_PUBLIC_KEY env var on auth-svc matches private key
  2. Check if token has expired (JWT has exp claim)
  3. Ensure X-Forwarded-For header not being modified by nginx

### `token_expired`
- **HTTP:** 401
- **Cause:** Access token older than 15 minutes
- **Solution:**
  1. Client should use refresh_token to get new access_token
  2. POST /api/v1/auth/refresh with refresh_token
  3. If refresh fails, user must log in again
  4. See [JWT Token Lifecycle](/docs/PLD-Complete-Reference.html#jwt-token-lifecycle)

### `refresh_failed`
- **HTTP:** 401
- **Cause:** Refresh token invalid, expired, or family rotated (security)
- **Root Cause:** May indicate account compromised (token reuse detected)
- **Solution:**
  1. Force user to log in again
  2. Check auth service logs for security events
  3. If pattern repeats, review user account activity

### `account_deactivated`
- **HTTP:** 403
- **Cause:** User's account has been deactivated by admin or user themselves
- **Solution:**
  1. User must contact support to reactivate
  2. Check user status: admin-svc → GET /users/:user_id/status
  3. Admin can reactivate: admin-svc → PATCH /users/:user_id/status

## Authentication Flow Errors

### `sso_exchange_failed`
- **HTTP:** 401
- **Cause:** Failed to exchange auth code for Google tokens
- **Root Causes:**
  - PKCE verifier mismatch
  - Auth code expired (>10 min)
  - Invalid OAuth client credentials
- **Solution:**
  1. Check auth-svc logs: `docker logs pld-auth-svc | grep "exchange"`
  2. Verify GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are correct
  3. Try login again (auth code only valid once)
  4. Check browser console for PKCE errors

### `sso_userinfo_failed`
- **HTTP:** 401
- **Cause:** Successfully got Google token, but failed to fetch user info
- **Root Causes:**
  - Google token service down
  - Invalid access token
  - Network timeout
- **Solution:**
  1. Check Google Workspace status: [Google Status](https://www.google.com/appsstatus)
  2. Check auth-svc can reach Google: `curl https://www.googleapis.com/oauth2/v2/userinfo`
  3. Check network connectivity from VPS
  4. Review auth-svc logs

### `invalid_email`
- **HTTP:** 400
- **Cause:** Google returned email in invalid format
- **Root Causes:**
  - Corrupted OAuth response
  - Malicious IdP returning garbage
- **Solution:**
  1. Try using different Google account
  2. Contact Google support if persists
  3. Check auth-svc security logs

## Profile Errors

### `profile_fetch_failed`
- **HTTP:** 500
- **Cause:** Database query failed
- **Root Causes:**
  - Database connection lost
  - Corrupted data
  - Query timeout
- **Solution:**
  1. Check PostgreSQL: `docker exec pld-postgres pg_isready`
  2. Check profile-svc logs: `docker logs pld-profile-svc`
  3. Verify user_id exists in database
  4. Check database disk space: `docker exec pld-postgres df`

### `profile_update_failed`
- **HTTP:** 500
- **Cause:** Failed to save profile changes
- **Root Causes:**
  - Validation error
  - Database constraint violation
  - File upload failure (avatar)
- **Solution:**
  1. Check request payload matches schema
  2. Validate enum values (gender_identity, looking_for_gender)
  3. If avatar upload: verify file < 5MB, format is jpg/png/webp
  4. Check profile-svc logs

### `profile_incomplete`
- **HTTP:** 400
- **Cause:** User hasn't completed profile wizard
- **Root Causes:**
  - User is still in "new" status
  - Required fields missing
- **Solution:**
  1. Complete profile wizard (steps 1-5)
  2. Check user.status in database: should be "verified"
  3. Verify all required fields filled

## Friend & Room Errors

### `friend_request_not_found`
- **HTTP:** 404
- **Cause:** Friend request doesn't exist or already processed
- **Solution:**
  1. Check request_id is correct UUID
  2. Verify request status (might be already accepted/declined)
  3. Query DB: `SELECT * FROM friend_requests WHERE request_id = $1`

### `already_friends`
- **HTTP:** 403
- **Cause:** Users are already friends
- **Solution:**
  1. List existing friends: GET /api/v1/rooms
  2. To message: use existing room_id
  3. Cannot send duplicate friend request

### `self_request_not_allowed`
- **HTTP:** 400
- **Cause:** User tried to friend request themselves
- **Solution:**
  1. This is rejected by backend
  2. Check if user_id is being set correctly in frontend

### `friend_request_expired`
- **HTTP:** 410
- **Cause:** Friend request expired (7-day auto-expiry)
- **Solution:**
  1. Send new friend request
  2. Note: Expired requests auto-deleted by background job

### `room_not_found`
- **HTTP:** 404
- **Cause:** Chat room doesn't exist
- **Solution:**
  1. Verify room_id format (should be UUID)
  2. Check if friend request was accepted (creates room)
  3. Check room_id in database

## Chat & Messaging Errors

### `message_send_failed`
- **HTTP:** 500
- **Cause:** Failed to store message
- **Root Causes:**
  - Room not found
  - Database error
  - Rate limit (5 msg/sec per room)
- **Solution:**
  1. Check room exists: GET /api/v1/rooms/:room_id
  2. Verify you're member of room
  3. Check rate limit: wait 1 second between messages
  4. Check chat-svc logs

### `message_content_invalid`
- **HTTP:** 400
- **Cause:** Message content doesn't meet requirements
- **Root Causes:**
  - Empty message
  - Content > 5000 chars
  - Invalid message_type
- **Solution:**
  1. Verify message not empty
  2. Keep message under 5000 characters
  3. Use message_type: "text", "voice_note", "system"

### `websocket_auth_failed`
- **HTTP:** 401 (during WebSocket upgrade)
- **Cause:** WebSocket connection attempted without valid JWT
- **Solution:**
  1. Verify JWT included in WebSocket handshake
  2. Check JWT not expired
  3. WebSocket uses same JWT as HTTP requests
  4. Test: `wss://dating.level-up.dev/ws/chat/:room_id`

### `websocket_origin_rejected`
- **HTTP:** 403 (during WebSocket upgrade)
- **Cause:** Request origin not in allowlist
- **Root Cause:** Only dating.level-up.dev allowed
- **Solution:**
  1. Must request from same domain
  2. Cannot use localhost for WebSocket in production
  3. Check nginx CORS config

## Rate Limiting Errors

### `rate_limit_exceeded`
- **HTTP:** 429
- **Cause:** Too many requests to endpoint
- **Limits:**
  - Chat: 5 messages/sec per room
  - Avatar upload: 3 uploads/10sec per user
  - Votes: 2 votes/10sec per user
  - Search: 10 requests/min per user
  - Friend requests: 20/day per user
- **Solution:**
  1. Wait before retrying (see Retry-After header)
  2. Implement exponential backoff in client
  3. Check if user is being rate-limited intentionally (spam check)

### `idempotency_key_duplicate`
- **HTTP:** 400
- **Cause:** Same X-Idempotency-Key used too recently
- **Purpose:** Prevents duplicate mutations on retry
- **Solution:**
  1. Generate new idempotency key for each request
  2. Reuse same key only for retries within 24h
  3. See [Idempotency Pattern](/docs/PLD-Complete-Reference.html#idempotency)

## File Upload Errors

### `avatar_invalid_format`
- **HTTP:** 400
- **Cause:** File type not jpg/png/webp
- **Solution:**
  1. Convert image to JPG or PNG
  2. Check Content-Type header is correct
  3. Verify file is actually image (not text renamed)

### `avatar_too_large`
- **HTTP:** 413
- **Cause:** File > 5MB
- **Solution:**
  1. Compress image before upload
  2. Use online tools: [TinyPNG](https://tinypng.com/)
  3. Maximum dimensions: 2048x2048px

### `avatar_upload_failed`
- **HTTP:** 500
- **Cause:** Failed to store in MinIO
- **Root Causes:**
  - MinIO down
  - Disk full
  - S3 bucket misconfigured
- **Solution:**
  1. Check MinIO: `curl http://localhost:9000/minio/health/live`
  2. Check disk space: `docker exec pld-minio df`
  3. Verify bucket exists: `docker exec pld-minio mc ls local/avatars`

### `avatar_url_expired`
- **HTTP:** 410
- **Cause:** Avatar presigned URL expired (24h)
- **Solution:**
  1. Request fresh avatar URL
  2. Presigned URLs auto-refreshed by profile endpoint
  3. Cache URLs only short-term (max 1 hour)

## Matching & Suggestion Errors

### `suggestions_empty`
- **HTTP:** 200 (not an error, but no results)
- **Cause:** No matching suggestions available
- **Root Causes:**
  - All compatible users already matched/blocked
  - Matching algorithm found no matches
  - User profile incomplete (low profile_completeness)
- **Solution:**
  1. Complete profile (all 5 wizard steps)
  2. Broaden search criteria (age range, distance)
  3. Lower matching threshold (admin config)

### `matching_algorithm_error`
- **HTTP:** 500
- **Cause:** AI matching engine crashed
- **Root Causes:**
  - ML model corruption
  - Compute resource exhausted
  - Algorithm bug
- **Solution:**
  1. Check matching-svc logs
  2. Check available memory: `docker stats`
  3. Restart matching-svc: `docker restart pld-matching-svc`

## Database Errors

### `db_error`
- **HTTP:** 500
- **Cause:** Generic database error
- **Root Causes:**
  - Connection pool exhausted
  - Query timeout
  - Database down
- **Solution:**
  1. Check PostgreSQL is running: `docker ps | grep postgres`
  2. Check connection pool: admin-svc → GET /admin/db/connections
  3. Check logs: `docker logs pld-postgres | tail -50`
  4. Restart database if needed: `docker restart pld-postgres`

## Troubleshooting Flowchart

```
Error Received
      ↓
Check HTTP Status Code
      ↓
  ┌─────┬──────┬──────┬──────┐
  ↓     ↓      ↓      ↓      ↓
 400   401    403    500    502
  ↓     ↓      ↓      ↓      ↓
Bad   Auth  Forbid Server  Gateway
Req   Error  Error  Error   Error
  ↓     ↓      ↓      ↓      ↓
Vali- Check Token  Check Check
date  JWT   Valid  Logs  Nginx
Payload Exp  Per   &     Status
    & Token  DB    Stack &
    Checks   Trace Backend
```

## Debug Checklist

### Network & Access
- [ ] Can reach service endpoint (curl to /health works)
- [ ] Firewall doesn't block traffic
- [ ] DNS resolves correctly (nslookup dating.level-up.dev)
- [ ] VPS can reach external services (Google OAuth)

### Authentication
- [ ] JWT not expired (check exp claim)
- [ ] Session cookie present and valid
- [ ] CORS headers allow origin
- [ ] Authorization header format: "Bearer <token>"

### Data & Database
- [ ] Resource exists in database
- [ ] User has permission to access resource
- [ ] Required fields present in request
- [ ] Data types match schema (UUID vs string)

### Service Health
- [ ] Service container is running
- [ ] Service responding to /health
- [ ] No obvious errors in logs
- [ ] Resource limits not exceeded (memory, disk)

### Integration
- [ ] Dependencies accessible (DB, Redis, MinIO)
- [ ] Configuration correct (.env vars)
- [ ] No version mismatches between services
- [ ] Docker networks properly configured

## Logging & Debugging

### View Service Logs
```bash
# Real-time logs
docker logs -f pld-auth-svc

# Last 100 lines
docker logs pld-auth-svc --tail 100

# With timestamps
docker logs pld-auth-svc -t

# Since specific time
docker logs pld-auth-svc --since 2026-05-18T10:00:00Z
```

### Enable Debug Logging
```bash
# Update .env
LOG_LEVEL=debug

# Restart service
docker-compose restart auth-svc

# View debug logs
docker logs -f pld-auth-svc | grep DEBUG
```

### Database Debugging
```bash
# Connect to database
docker exec -it pld-postgres psql -U postgres -d dating_zone

# Query for issues
SELECT * FROM users WHERE user_id = 'xxx';
SELECT * FROM friend_requests WHERE status = 'pending' AND expires_at < NOW();
```

## Contact Support

If error cannot be resolved with this guide:

1. **Collect information:**
   - Error code and message
   - HTTP status code
   - Request method and endpoint
   - Relevant service logs (last 50 lines)
   - Database state (screenshot of relevant row)

2. **Create issue:**
   - Include all information above
   - Expected vs actual behavior
   - Steps to reproduce
   - Username/user_id if applicable

3. **Escalation:**
   - If blocking production: page on-call engineer
   - If data loss: involve database team immediately
   - If security issue: notify security team

## References

- [PLD Complete Reference](/docs/PLD-Complete-Reference.html)
- [API Endpoints](/docs/PLD-Complete-Reference.html#endpoints)
- [JWT Lifecycle](/docs/PLD-Complete-Reference.html#jwt-token-lifecycle)
- [Rate Limiting](/docs/PLD-Complete-Reference.html#rate-limiting)
