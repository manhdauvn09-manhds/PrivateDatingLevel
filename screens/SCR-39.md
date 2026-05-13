# SCR-39: Account Suspended

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-39 |
| Group | Module I: Safety |
| Module | Module I: Safety |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 (limited) |
| Backend Service | profile-svc |
| Navigate From | Any (system forced) |
| Navigate To | SCR-40 (appeal), SCR-03 (logout) |

## Architecture Context

**API Gateway**: Kong
**Backend Service**: profile-svc (checks suspension status)
**Security**: JWT RS256 limited scope (can only access account info)
**Force Navigation**: System middleware intercepts all navigation to SCR-39 first
**Database**: dating_zone.users (status, suspended_reason, suspended_until)

## Wireframe

```
┌─────────────────────────────┐
│  Account Suspended          │
├─────────────────────────────┤
│                             │
│  ⛔ Account Suspended        │
│                             │
│  Your account has been      │
│  temporarily suspended.     │
│                             │
│  📋 Reason:                 │
│  Violation of Community     │
│  Guidelines - Harassment    │
│                             │
│  ⏱️  Duration:               │
│  3 days remaining           │
│  Expires: 2026-04-16        │
│                             │
│  💬 What to do?             │
│  Review our guidelines at   │
│  support.example.com        │
│                             │
│  [Submit Appeal]            │
│  [Logout]                   │
│                             │
└─────────────────────────────┘
```

## Component Tree (React)

```
SuspendedScreen
├── Scaffold (no BottomNav component (md:hidden))
│   ├── AppBar (disabled back button)
│   ├── Center
│   │   └── Column
│   │       ├── Icon (⛔)
│   │       ├── Text ("Account Suspended")
│   │       ├── Divider
│   │       ├── Card (Reason)
│   │       ├── Card (Duration countdown)
│   │       ├── Card (Appeal info)
│   │       ├── Divider
│   │       ├── ElevatedButton (Submit Appeal)
│   │       └── TextButton (Logout)
```

## Data Models (TypeScript)

```typescript
// suspension_info.ts
class SuspensionInfo {
  final String userId;
  final String status; // "suspended"
  final String reason;
  final DateTime suspendedUntil;
  final String? adminNote;

  const SuspensionInfo({
    required this.userId,
    required this.status,
    required this.reason,
    required this.suspendedUntil,
    this.adminNote,
  });

  Duration get timeRemaining {
    final now = DateTime.now();
    return suspendedUntil.difference(now);
  }

  bool get isExpired => timeRemaining.isNegative;

  factory SuspensionInfo.fromJson(Map<String, dynamic> json) {
    return SuspensionInfo(
      userId: json['user_id'],
      status: json['status'],
      reason: json['suspended_reason'],
      suspendedUntil: DateTime.parse(json['suspended_until']),
      adminNote: json['admin_note'],
    );
  }
}
```

## State Management (TanStack Query / Zustand)

```typescript
// suspension.store.ts
final suspensionInfoProvider = useQuery hook<SuspensionInfo>((ref) async {
  final repository = queryClient.getQueryData / useStore(userRepositoryProvider);
  return repository.getSuspensionInfo();
});

final countdownProvider = useEffect + WebSocket/SSE hook<Duration>((ref) {
  return Stream.periodic(const Duration(seconds: 1)).asyncMap((_) async {
    final suspension = await queryClient.getQueryData / useStore(suspensionInfoProvider.future);
    return suspension.timeRemaining;
  });
});
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Init | Fetch suspension info | Skeleton loaders |
| Suspended | Status = "suspended" | Display suspension details | Full suspended UI |
| Countdown | Duration > 0 | Update countdown timer | Timer updates each second |
| Expired | Duration <= 0 | Auto-refresh, account unsuspended | Redirect to SCR-01 |
| Appeal Submitted | User submitted appeal | Show pending state | "Appeal submitted" toast |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Load Info | Screen init | GET /api/v1/users/me/suspension | SuspensionInfo | - |
| Submit Appeal | User taps button | POST /api/v1/appeals | Appeal{status: "pending"} | SCR-39 (refresh) |
| Logout | User taps logout | POST /api/v1/auth/logout | {success} | SCR-03 |
| Auto-refresh | Countdown expired | Check status → if unsuspended redirect | Users{status: "active"} | SCR-01 |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| GET | /api/v1/users/me/suspension | profile-svc | - | SuspensionInfo | 404 (not suspended), 401 |
| POST | /api/v1/appeals | admin-svc | {reason} | Appeal{id, status} | 400 (existing appeal), 401 |
| POST | /api/v1/auth/logout | auth-svc | - | {success} | 401 |

## API Request/Response Examples

```json
// GET /api/v1/users/me/suspension
{
  "user_id": "user_001",
  "status": "suspended",
  "suspended_reason": "Harassment",
  "suspended_until": "2026-04-16T00:00:00Z",
  "admin_note": "User violated community guidelines."
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| users | dating_zone | id, status, suspended_reason, suspended_until | Suspension record |
| appeals | dating_zone | user_id, reason, status, created_at | Appeal history |

## DB Query Patterns

```sql
-- Check if user is suspended
SELECT status, suspended_reason, suspended_until FROM users WHERE id = ? AND status = 'suspended';

-- Auto-unsuspend (scheduled job)
UPDATE users SET status = 'active', suspended_reason = NULL, suspended_until = NULL
WHERE status = 'suspended' AND suspended_until < NOW();
```

## Business Rules (Vietnamese)

- Khi users.status = 'suspended', bất kỳ đăng nhập nào cũng navigate tới SCR-39
- Hiển thị: reason, suspended_until (countdown), appeal button
- Logout: xóa token, navigate SCR-03
- Thời gian: hiển thị dạng "X ngày Y giờ Z phút" còn lại
- Countdown cập nhật mỗi giây
- Nếu suspended_until <= NOW(): auto-unsuspend (cron job chạy mỗi phút)
- Chỉ 1 active appeal tại 1 thời điểm

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Not Suspended | 404 | "Account is active" | Redirect to SCR-01 |
| Existing Appeal | 400 | "Appeal already submitted" | Show pending state |
| Unauthorized | 401 | "Invalid session" | Logout |
| Server Error | 500 | "Failed to load suspension info" | Retry |

## Navigation Guards

- Force navigation to SCR-39 if status = 'suspended' (before any other screen)
- Back button disabled
- No access to bottom nav
- Only buttons: Appeal, Logout

## Web Implementation Notes (Next.js 14)

- Check suspension status on app launch (before showing main nav)
- Implement countdown timer (Stream-based, updates each second)
- Show formatted duration ("X days Y hours Z minutes")
- Disable all navigation except Appeal and Logout
- Implement auto-redirect when countdown expires
- Use WidgetsBindingObserver to refresh status on resume
- Add notification for suspension details (one-time)

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).