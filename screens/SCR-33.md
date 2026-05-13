# SCR-33: Settings Main

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-33 |
| Group | Module H: Settings |
| Module | Module H: Settings |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 |
| Backend Service | profile-svc |
| Navigate From | SCR-01 (bottom nav tab) |
| Navigate To | SCR-34, SCR-35, SCR-36, SCR-37, SCR-03 (logout) |

## Architecture Context

**API Gateway**: Kong (port 8000)
**Backend Service**: profile-svc (user settings), auth-svc (logout)
**Cache Layer**: Redis 7.x for user settings cache
**Security**: JWT RS256, httpOnly cookie for token persistence
**Database**: dating_zone schema — users, notification_settings tables
**Local Storage**: httpOnly cookie for device credentials

## Wireframe

```
┌─────────────────────────────┐
│  Settings                   │
├─────────────────────────────┤
│  👤 Account Settings        │
│  ├─ Privacy Settings    >   │
│  ├─ Notification Prefs  >   │
│  ├─ Block List          >   │
│  └─ App Lock            >   │
│                             │
│  ℹ️  About & Help           │
│  ├─ About App           >   │
│  ├─ Privacy Policy      >   │
│  ├─ Terms of Service    >   │
│  └─ Contact Support     >   │
│                             │
│  🔐 Account Management      │
│  ├─ Change Password     >   │
│  ├─ Logout              [!] │
│  └─ Delete Account      [!!]│
├─────────────────────────────┤
│  Version 1.2.3              │
│  ← Home  Notif  Profile →   │
└─────────────────────────────┘
```

## Component Tree (React)

```
SettingsScreen
├── Scaffold
│   ├── AppBar ("Settings")
│   ├── SingleChildScrollView
│   │   └── Column
│   │       ├── SettingSection ("Account Settings")
│   │       │   ├── SettingTile (Privacy)
│   │       │   ├── SettingTile (Notifications)
│   │       │   ├── SettingTile (Block List)
│   │       │   └── SettingTile (App Lock)
│   │       ├── Divider
│   │       ├── SettingSection ("About & Help")
│   │       │   ├── SettingTile (About)
│   │       │   ├── SettingTile (Privacy Policy)
│   │       │   ├── SettingTile (Terms)
│   │       │   └── SettingTile (Support)
│   │       ├── Divider
│   │       ├── SettingSection ("Account Management")
│   │       │   ├── SettingTile (Change Password)
│   │       │   ├── SettingTile (Logout, red)
│   │       │   └── SettingTile (Delete Account, red)
│   │       └── VersionText
│   └── BottomNav component (md:hidden)
```

## Data Models (TypeScript)

```typescript
// user_settings.ts
class UserSettings {
  final String userId;
  final bool profileVisible;
  final bool showOnlineStatus;
  final bool biometricEnabled;
  final bool pinEnabled;
  final DateTime lastModified;

  const UserSettings({
    required this.userId,
    required this.profileVisible,
    required this.showOnlineStatus,
    required this.biometricEnabled,
    required this.pinEnabled,
    required this.lastModified,
  });

  factory UserSettings.fromJson(Map<String, dynamic> json) {
    return UserSettings(
      userId: json['user_id'],
      profileVisible: json['profile_visible'] ?? true,
      showOnlineStatus: json['show_online_status'] ?? true,
      biometricEnabled: json['biometric_enabled'] ?? false,
      pinEnabled: json['pin_enabled'] ?? false,
      lastModified: DateTime.parse(json['last_modified']),
    );
  }

  Map<String, dynamic> toJson() => {
    'user_id': userId,
    'profile_visible': profileVisible,
    'show_online_status': showOnlineStatus,
    'biometric_enabled': biometricEnabled,
    'pin_enabled': pinEnabled,
    'last_modified': lastModified.toIso8601String(),
  };
}
```

## State Management (TanStack Query / Zustand)

```typescript
// settings.store.ts
final userSettingsProvider = Zustand store<
    UserSettingsNotifier,
    AsyncValue<UserSettings>>((ref) {
  final repository = queryClient.getQueryData / useStore(userRepositoryProvider);
  return UserSettingsNotifier(repository);
});

class UserSettingsNotifier extends StateNotifier<AsyncValue<UserSettings>> {
  final UserRepository _repository;

  UserSettingsNotifier(this._repository) : super(const AsyncValue.loading()) {
    fetchSettings();
  }

  Future<void> fetchSettings() async {
    try {
      final settings = await _repository.getUserSettings();
      state = AsyncValue.data(settings);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> logout() async {
    try {
      await _repository.logout();
      // Clear httpOnly cookie
      final storage = cookies() // Next.js next/headers;
      await storage.deleteAll();
    } catch (e) {
      rethrow;
    }
  }

  Future<void> deleteAccount() async {
    try {
      await _repository.deleteAccount();
      await logout();
    } catch (e) {
      rethrow;
    }
  }
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Screen init | Fetch user settings | Loading indicators |
| Loaded | Settings fetched | Display menu | Full menu visible |
| LoggingOut | User taps logout | Clear storage, auth flow | Navigate to SCR-03 |
| Deleting | Deletion confirmed | Call delete API | Progress dialog |
| Error | API error | Show error toast | Retry option |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Open Privacy Settings | Tap | - | - | SCR-34 |
| Open Notifications | Tap | - | - | SCR-35 |
| Open Block List | Tap | - | - | SCR-36 |
| Open App Lock | Tap | - | - | SCR-37 |
| Logout | Tap + confirm | POST /api/v1/auth/logout | {success} | SCR-03 |
| Delete Account | Tap + double-confirm | POST /api/v1/account/delete | {success} | SCR-03 |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| GET | /api/v1/users/me/settings | profile-svc | - | UserSettings | 401 Unauthorized |
| POST | /api/v1/auth/logout | auth-svc | - | {success: true} | 401 Unauthorized |
| POST | /api/v1/account/delete | profile-svc | {confirmation_token} | {success: true} | 400 Bad Request, 403 Forbidden |

## API Request/Response Examples

```json
// GET /api/v1/users/me/settings
{
  "user_id": "user_001",
  "profile_visible": true,
  "show_online_status": true,
  "biometric_enabled": false,
  "pin_enabled": false,
  "last_modified": "2026-04-12T15:30:00Z"
}

// POST /api/v1/account/delete
Request: { "confirmation_token": "token_abc" }
Response: { "success": true, "scheduled_deletion_at": "2026-04-20T00:00:00Z" }
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| users | dating_zone | id, status, deleted_at | Account lifecycle |
| notification_settings | dating_zone | user_id, type, enabled | Settings cache |

## DB Query Patterns

```sql
-- Soft delete account (30-day grace)
UPDATE users SET status = 'deactivating', deleted_at = NOW() + INTERVAL 30 DAY
WHERE id = ? AND status IN ('active', 'verified');

-- Permanent delete (after grace period)
DELETE FROM users WHERE id = ? AND status = 'deactivating' AND deleted_at < NOW();
```

## Business Rules (Vietnamese)

- Cài đặt được lưu cache trên Redis 1 giờ
- Logout: xóa token từ httpOnly cookie, đóng tất cả phiên
- Xóa tài khoản: yêu cầu xác nhận 2 lần, có thời gian chờ 30 ngày (soft delete)
- Không thể hủy xóa sau khi đã xác nhận lần thứ 2
- Khi xóa: tất cả message, friend request bị xóa; avatar/photo được giữ trong backup
- Logout trên thiết bị này không ảnh hưởng phiên khác
- Thay đổi cài đặt: invalidate cache ngay lập tức

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Unauthorized | 401 | "Session expired" | Navigate to login |
| Delete Failed | 400 | "Cannot delete account" | Show error details |
| Network Error | - | "Connection lost" | Offline mode |

## Navigation Guards

- Require auth token
- If account marked for deletion → SCR-39 (suspended)
- After logout → clear all provider state → SCR-03

## Web Implementation Notes (Next.js 14)

- Use SettingsProvider (TanStack Query / Zustand) for user settings state
- Implement logout confirmation dialog (2-button)
- Implement delete confirmation dialog (text field: "CONFIRM_DELETE" entry)
- Use httpOnly cookie for token storage (not localStorage)
- Add analytics tracking for settings changes
- Graceful offline handling with connectivity_plus

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).