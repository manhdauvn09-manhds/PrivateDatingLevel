# SCR-32: Notification Center

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-32 |
| Group | Module H: Notifications |
| Module | Module H: Notifications |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 |
| Backend Service | notification-svc |
| Navigate From | SCR-01 (bottom nav tab) |
| Navigate To | SCR-15 (friend request), SCR-18 (message), SCR-26 (vote result) |

## Architecture Context

**API Gateway**: All requests routed through Kong (port 8000)
**Backend Service**: notification-svc (microservice)
**Cache Layer**: Redis 7.x for notification counts & unread tracking
**Security**: JWT RS256 token validation, PII filtering applied to sender info
**Database**: dating_zone schema — notifications table
**Real-time**: WebSocket via notification-svc for push updates

## Wireframe

```
┌─────────────────────────────┐
│  Notification Center        │
│  [Sort ▼] [Filter ▼]       │
├─────────────────────────────┤
│  ⭕ UNREAD (3)              │
│  ┌───────────────────────┐  │
│  │ Friend Request        │  │
│  │ from @alice           │  │
│  │ 2 hours ago           │  │
│  └───────────────────────┘  │
│  ┌───────────────────────┐  │
│  │ New Message           │  │
│  │ from @bob: "Hi there" │  │
│  │ 1 hour ago            │  │
│  └───────────────────────┘  │
│  ┌───────────────────────┐  │
│  │ You Leveled Up!       │  │
│  │ Reached Level 3       │  │
│  │ 30 mins ago           │  │
│  └───────────────────────┘  │
│                             │
│  ⭕ READ (8)                │
│  ┌───────────────────────┐  │
│  │ System Notice         │  │
│  │ Maintenance scheduled │  │
│  │ 3 days ago            │  │
│  └───────────────────────┘  │
│  [Load More...]             │
├─────────────────────────────┤
│  ← Home  Notif  Profile →   │
└─────────────────────────────┘
```

## Component Tree (React)

```
NotificationCenterScreen
├── Scaffold
│   ├── AppBar ("Notifications")
│   │   ├── Badge (unread count)
│   │   └── MenuButton (sort/filter)
│   ├── pull-to-refresh hook (mobile) / button (desktop)
│   │   └── ListView.builder
│   │       ├── SliverStickyHeader (UNREAD)
│   │       │   └── NotificationTile
│   │       │       ├── Avatar (sender)
│   │       │       ├── Column (title, body, time)
│   │       │       ├── Indicator (unread dot)
│   │       │       └── button / Link (onTap)
│   │       ├── SliverStickyHeader (READ)
│   │       │   └── NotificationTile (dimmed)
│   │       └── LoadMoreButton
│   └── BottomNav component (md:hidden)
│       ├── Item (Home)
│       ├── Item (Notifications) [ACTIVE]
│       └── Item (Profile)
```

## Data Models (TypeScript)

```typescript
// notification.ts
class Notification {
  final String id;
  final String userId;
  final String type; // friend_request, message, vote_result, level_up, system, re_verify
  final String title;
  final String body;
  final Map<String, dynamic>? dataJson;
  final DateTime? readAt;
  final DateTime createdAt;
  final String? senderNickname;
  final String? senderAvatarUrl;

  const Notification({
    required this.id,
    required this.userId,
    required this.type,
    required this.title,
    required this.body,
    this.dataJson,
    this.readAt,
    required this.createdAt,
    this.senderNickname,
    this.senderAvatarUrl,
  });

  bool get isRead => readAt != null;

  factory Notification.fromJson(Map<String, dynamic> json) {
    return Notification(
      id: json['id'],
      userId: json['user_id'],
      type: json['type'],
      title: json['title'],
      body: json['body'],
      dataJson: json['data_json'] as Map<String, dynamic>?,
      readAt: json['read_at'] != null ? DateTime.parse(json['read_at']) : null,
      createdAt: DateTime.parse(json['created_at']),
      senderNickname: json['sender_nickname'],
      senderAvatarUrl: json['sender_avatar_url'],
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'user_id': userId,
    'type': type,
    'title': title,
    'body': body,
    'data_json': dataJson,
    'read_at': readAt?.toIso8601String(),
    'created_at': createdAt.toIso8601String(),
  };
}
```

## State Management (TanStack Query / Zustand)

```typescript
// notification.store.ts
final notificationRepositoryProvider = Provider((ref) => NotificationRepository());

final notificationsProvider = Zustand store<
    NotificationNotifier,
    AsyncValue<List<Notification>>>((ref) {
  final repository = queryClient.getQueryData / useStore(notificationRepositoryProvider);
  return NotificationNotifier(repository);
});

final unreadCountProvider = Provider<int>((ref) {
  final notifications = queryClient.getQueryData / useStore(notificationsProvider);
  return notifications.whenData((list) =>
      list.where((n) => !n.isRead).length).value ?? 0;
});

class NotificationNotifier extends StateNotifier<AsyncValue<List<Notification>>> {
  final NotificationRepository _repository;

  NotificationNotifier(this._repository) : super(const AsyncValue.loading()) {
    fetchNotifications();
  }

  Future<void> fetchNotifications({String? cursor}) async {
    try {
      state = const AsyncValue.loading();
      final notifications = await _repository.getNotifications(
        limit: 50,
        before: cursor,
      );
      state = AsyncValue.data(notifications);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> markAsRead(String notificationId) async {
    try {
      await _repository.markAsRead(notificationId);
      state.whenData((list) {
        final updated = list.map((n) =>
          n.id == notificationId ? n.copyWith(readAt: DateTime.now()) : n
        ).toList();
        state = AsyncValue.data(updated);
      });
    } catch (e) {
      rethrow;
    }
  }
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load | Show spinner | Skeleton loaders |
| Loaded | Notifications fetched | Display list grouped by read/unread | List visible |
| Empty | No notifications | Show empty state message | "No notifications" text |
| Error | API error | Show retry button | Error banner |
| Refreshing | User pulls down | Reload from server | Refresh indicator |
| Marking | User taps notification | Call mark-read API | Transition to read state |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Fetch Notifications | Screen load, Pull refresh | GET /api/v1/notifications?limit=50 | NotificationList[] | - |
| Tap Notification | User taps item | PUT /api/v1/notifications/{id}/read | {success} | deepLink (context-dependent) |
| Load More | Scroll to bottom | GET /api/v1/notifications?limit=50&before={cursor} | NotificationList[] | - |
| Sort | User taps sort menu | Client-side filter | - | Refresh view |
| Filter | User taps filter | Client-side filter (by type) | - | Refresh view |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| GET | /api/v1/notifications?limit=50&before={cursor} | notification-svc | - | {notifications: Notification[], cursor?: string} | 401 Unauthorized, 429 RateLimit |
| PUT | /api/v1/notifications/{id}/read | notification-svc | - | {success: true, read_at: ISO8601} | 404 Not Found, 403 Forbidden |
| PUT | /api/v1/notifications/read-all | notification-svc | - | {success: true} | 401 Unauthorized |

## API Request/Response Examples

```json
// GET /api/v1/notifications?limit=50
{
  "notifications": [
    {
      "id": "notif_abc123",
      "user_id": "user_001",
      "type": "friend_request",
      "title": "New Friend Request",
      "body": "Alice sent you a friend request",
      "data_json": {
        "requester_user_id": "user_alice",
        "requester_nickname": "alice",
        "requester_avatar_url": "https://..."
      },
      "read_at": null,
      "created_at": "2026-04-13T10:30:00Z",
      "sender_nickname": "alice",
      "sender_avatar_url": "https://..."
    }
  ],
  "cursor": "notif_xyz789"
}

// PUT /api/v1/notifications/notif_abc123/read
{
  "success": true,
  "read_at": "2026-04-13T10:35:00Z"
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| notifications | dating_zone | user_id, type, title, body, data_json, read_at, created_at, sender_user_id | Store all user notifications |
| users | dating_zone | id, nickname, avatar_url | Sender info (denormalized) |

## DB Query Patterns

```sql
-- Fetch unread notifications (paginated)
SELECT id, user_id, type, title, body, data_json, read_at, created_at,
       (SELECT nickname FROM users u WHERE u.id = n.sender_user_id) AS sender_nickname,
       (SELECT avatar_url FROM users u WHERE u.id = n.sender_user_id) AS sender_avatar_url
FROM notifications n
WHERE user_id = ? AND read_at IS NULL
ORDER BY created_at DESC
LIMIT 50;

-- Mark notification as read
UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?;

-- Count unread (Redis optimized)
ZCARD notifications:unread:{user_id}
```

## Business Rules (Vietnamese)

- Thông báo được sắp xếp theo thời gian tạo (mới nhất trước)
- Nhóm riêng: chưa đọc (unread) và đã đọc (read)
- Khi người dùng chạm vào thông báo, tự động ghi nhận là đã đọc
- Giới hạn: 50 thông báo mỗi lần tải (phân trang cursor-based)
- Chỉ hiển thị 6 tháng dữ liệu lịch sử
- Badge count cập nhật real-time qua WebSocket
- Loại: friend_request → SCR-15, message → SCR-18, vote_result → SCR-26, level_up → SCR-26, system → detail modal, re_verify → SCR-08
- Xóa thông báo: không hỗ trợ, chỉ dùng "đánh dấu đã đọc"

## Error Handling

| Error | HTTP Code | Message | Action |
|-------|-----------|---------|--------|
| Unauthorized | 401 | "Token expired or invalid" | Clear httpOnly cookie, navigate to login |
| Rate Limited | 429 | "Too many requests" | Show toast, retry after 60s |
| Server Error | 500 | "Failed to load notifications" | Show retry button |
| Network Error | - | "No internet connection" | Show offline mode |

## Navigation Guards

- Require auth token in httpOnly cookie
- If suspended (users.status = 'suspended') → force to SCR-39
- If no notifications → show empty state
- Deep link handlers: friend_request→SCR-15, message→SCR-18, etc.

## Web Implementation Notes (Next.js 14)

- Use TanStack Query / Zustand useQuery hook for async loading
- Implement cursor-based pagination with ListView.builder
- Use BlocListener to react to mark-read completion
- Badge count provider: subscribe to unreadCountProvider on bottom nav
- Add haptic feedback on tap (vibrate)
- Cache notifications in device localStorage (localStorage)
- Implement connection lost indicator using Connectivity plugin
- Real-time updates: listen to notification-svc WebSocket channel
- Swipe to dismiss: mark as read on swipe left

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).