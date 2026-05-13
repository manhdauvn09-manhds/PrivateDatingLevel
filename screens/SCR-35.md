# SCR-35: Settings Notifications

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-35 |
| Group | Module H: Settings |
| Module | Module H: Settings |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 |
| Backend Service | notification-svc |
| Navigate From | SCR-33 |
| Navigate To | SCR-33 (back) |

## Architecture Context

**API Gateway**: Kong
**Backend Service**: notification-svc
**Cache Layer**: Redis 7.x — notification preferences
**Security**: JWT RS256
**Database**: dating_zone.notification_settings (per-type toggles)

## Wireframe

```
┌─────────────────────────────┐
│  Notification Preferences   │
│  ← Back                     │
├─────────────────────────────┤
│                             │
│  💬 Message Notifications   │
│  [Toggle] ON                │
│  New messages from friends  │
│                             │
│  👋 Friend Requests         │
│  [Toggle] ON                │
│  Incoming friend requests   │
│                             │
│  ⭐ Votes & Level Ups       │
│  [Toggle] ON                │
│  Vote results & level ups   │
│                             │
│  🔔 System Notifications    │
│  [Toggle] ON                │
│  Updates, maintenance, etc  │
│                             │
│  🔐 Re-Verification         │
│  [Toggle] ON                │
│  Reminders to verify        │
│                             │
│  [Save Changes]             │
├─────────────────────────────┤
│  ← Home  Notif  Profile →   │
└─────────────────────────────┘
```

## Component Tree (React)

```
NotificationPreferencesScreen
├── Scaffold
│   ├── AppBar ("Notification Preferences")
│   ├── SingleChildScrollView
│   │   └── Column
│   │       ├── SwitchListTile (Messages)
│   │       ├── SwitchListTile (Friend Requests)
│   │       ├── SwitchListTile (Votes & Level Ups)
│   │       ├── SwitchListTile (System)
│   │       ├── SwitchListTile (Re-Verification)
│   │       ├── Divider
│   │       └── ElevatedButton (Save)
│   └── BottomNav component (md:hidden)
```

## Data Models (TypeScript)

```typescript
// notification_preferences.ts
class NotificationPreferences {
  final String userId;
  final bool messagesEnabled;
  final bool requestsEnabled;
  final bool votesEnabled;
  final bool systemEnabled;
  final bool reverifyEnabled;

  const NotificationPreferences({
    required this.userId,
    required this.messagesEnabled,
    required this.requestsEnabled,
    required this.votesEnabled,
    required this.systemEnabled,
    required this.reverifyEnabled,
  });

  factory NotificationPreferences.fromJson(Map<String, dynamic> json) {
    return NotificationPreferences(
      userId: json['user_id'],
      messagesEnabled: json['messages_enabled'] ?? true,
      requestsEnabled: json['requests_enabled'] ?? true,
      votesEnabled: json['votes_enabled'] ?? true,
      systemEnabled: json['system_enabled'] ?? true,
      reverifyEnabled: json['reverify_enabled'] ?? true,
    );
  }

  Map<String, dynamic> toJson() => {
    'user_id': userId,
    'messages_enabled': messagesEnabled,
    'requests_enabled': requestsEnabled,
    'votes_enabled': votesEnabled,
    'system_enabled': systemEnabled,
    'reverify_enabled': reverifyEnabled,
  };
}
```

## State Management (TanStack Query / Zustand)

```typescript
// notification_prefs.store.ts
final notificationPrefsProvider = Zustand store<
    NotificationPrefsNotifier,
    AsyncValue<NotificationPreferences>>((ref) {
  final repository = queryClient.getQueryData / useStore(notificationRepositoryProvider);
  return NotificationPrefsNotifier(repository);
});

class NotificationPrefsNotifier extends StateNotifier<AsyncValue<NotificationPreferences>> {
  final NotificationRepository _repository;

  NotificationPrefsNotifier(this._repository) : super(const AsyncValue.loading()) {
    fetchPreferences();
  }

  Future<void> fetchPreferences() async {
    try {
      final prefs = await _repository.getNotificationPreferences();
      state = AsyncValue.data(prefs);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> updatePreferences(NotificationPreferences prefs) async {
    try {
      await _repository.updateNotificationPreferences(prefs);
      state = AsyncValue.data(prefs);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
      rethrow;
    }
  }
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Init | Fetch preferences | Skeleton loaders |
| Loaded | Fetched | Display toggles | All toggles visible |
| Saving | Save tapped | Call API | Button loading state |
| Saved | Success | Cache updated | Toast "Saved" |
| Error | API fails | Show error | Retry option |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Toggle Messages | User taps | - | - | UI update |
| Toggle Requests | User taps | - | - | UI update |
| Toggle Votes | User taps | - | - | UI update |
| Toggle System | User taps | - | - | UI update |
| Toggle Re-verify | User taps | - | - | UI update |
| Save | User taps save button | PUT /api/v1/settings/notifications | {success} | SCR-33 |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| PUT | /api/v1/settings/notifications | notification-svc | {messages_enabled, requests_enabled, votes_enabled, system_enabled, reverify_enabled} | {success, updated_at} | 400, 401 |

## API Request/Response Examples

```json
// PUT /api/v1/settings/notifications
Request: {
  "messages_enabled": true,
  "requests_enabled": true,
  "votes_enabled": false,
  "system_enabled": true,
  "reverify_enabled": true
}
Response: {
  "success": true,
  "updated_at": "2026-04-13T11:05:00Z"
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| notification_settings | dating_zone | user_id, type, enabled | Per-type notification toggles |

## DB Query Patterns

```sql
-- Bulk upsert notification preferences
INSERT INTO notification_settings (user_id, type, enabled)
VALUES (?, 'message', ?), (?, 'request', ?), (?, 'vote', ?), ...
ON DUPLICATE KEY UPDATE enabled = VALUES(enabled);

-- Check before sending notification
SELECT enabled FROM notification_settings WHERE user_id = ? AND type = ?;
```

## Business Rules (Vietnamese)

- Mỗi loại thông báo có toggle độc lập
- Thay đổi có hiệu lực ngay lập tức
- Nếu toggle = false, không gửi thông báo loại đó (kiểm tra trước khi gửi)
- Khi deactivate tất cả: vẫn gửi system notifications (critical updates)
- Cache preferences 30 phút

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Invalid Settings | 400 | "Invalid notification settings" | Show details |
| Unauthorized | 401 | "Session expired" | Login |
| Server Error | 500 | "Failed to save" | Retry |

## Navigation Guards

- Require auth
- If suspended → SCR-39
- Back → SCR-33

## Web Implementation Notes (Next.js 14)

- Use local state for toggles before save (batch update)
- Implement "Save Changes" button
- Show confirmation toast
- Add analytics for preference changes
- Cache with localStorage backup

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).