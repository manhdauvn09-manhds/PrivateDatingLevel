# SCR-34: Settings Privacy

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-34 |
| Group | Module H: Settings |
| Module | Module H: Settings |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 |
| Backend Service | profile-svc |
| Navigate From | SCR-33 |
| Navigate To | SCR-33 (back) |

## Architecture Context

**API Gateway**: Kong
**Backend Service**: profile-svc
**Cache Layer**: Redis 7.x — user privacy settings
**Security**: JWT RS256, PII filtering
**Database**: dating_zone.users (profile_visible, show_online_status)

## Wireframe

```
┌─────────────────────────────┐
│  Privacy Settings           │
│  ← Back                     │
├─────────────────────────────┤
│                             │
│  👁️  Profile Visibility     │
│  [Toggle] ON                │
│  Show profile in discovery  │
│                             │
│  🟢 Online Status           │
│  [Toggle] ON                │
│  Let others see when online │
│                             │
│  🔒 Block List              │
│  You have blocked 2 users   │
│  [View Block List]      >   │
│                             │
│  💬 DM Requests             │
│  [Toggle] ON                │
│  Accept DM from anyone      │
│                             │
│  [Save Changes]             │
├─────────────────────────────┤
│  ← Home  Notif  Profile →   │
└─────────────────────────────┘
```

## Component Tree (React)

```
SettingsPrivacyScreen
├── Scaffold
│   ├── AppBar ("Privacy Settings")
│   │   └── BackButton
│   ├── SingleChildScrollView
│   │   └── Column
│   │       ├── SwitchListTile (Profile Visible)
│   │       ├── SwitchListTile (Online Status)
│   │       ├── ListTile (Block List)
│   │       ├── SwitchListTile (DM Requests)
│   │       ├── Divider
│   │       └── ElevatedButton (Save)
│   └── BottomNav component (md:hidden)
```

## Data Models (TypeScript)

```typescript
// privacy_settings.ts
class PrivacySettings {
  final String userId;
  final bool profileVisible;
  final bool showOnlineStatus;
  final bool dmRequestsOpen;

  const PrivacySettings({
    required this.userId,
    required this.profileVisible,
    required this.showOnlineStatus,
    required this.dmRequestsOpen,
  });

  factory PrivacySettings.fromJson(Map<String, dynamic> json) {
    return PrivacySettings(
      userId: json['user_id'],
      profileVisible: json['profile_visible'] ?? true,
      showOnlineStatus: json['show_online_status'] ?? true,
      dmRequestsOpen: json['dm_requests_open'] ?? true,
    );
  }

  Map<String, dynamic> toJson() => {
    'user_id': userId,
    'profile_visible': profileVisible,
    'show_online_status': showOnlineStatus,
    'dm_requests_open': dmRequestsOpen,
  };
}
```

## State Management (TanStack Query / Zustand)

```typescript
// privacy_settings.store.ts
final privacySettingsProvider = Zustand store<
    PrivacySettingsNotifier,
    AsyncValue<PrivacySettings>>((ref) {
  final repository = queryClient.getQueryData / useStore(userRepositoryProvider);
  return PrivacySettingsNotifier(repository);
});

class PrivacySettingsNotifier extends StateNotifier<AsyncValue<PrivacySettings>> {
  final UserRepository _repository;

  PrivacySettingsNotifier(this._repository) : super(const AsyncValue.loading()) {
    fetchSettings();
  }

  Future<void> fetchSettings() async {
    try {
      final settings = await _repository.getPrivacySettings();
      state = AsyncValue.data(settings);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> updateSettings(PrivacySettings settings) async {
    try {
      await _repository.updatePrivacySettings(settings);
      state = AsyncValue.data(settings);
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
| Loading | Screen init | Fetch settings | Skeleton loaders |
| Loaded | Settings fetched | Display toggles | Toggles visible |
| Saving | User taps save | Call API | Loading state |
| Saved | Update successful | Cache updated | Toast confirmation |
| Error | API error | Show error | Retry button |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Toggle Profile Visible | User taps | - | - | UI update |
| Toggle Online Status | User taps | - | - | UI update |
| Toggle DM Requests | User taps | - | - | UI update |
| Save Settings | User taps save button | PUT /api/v1/settings/privacy | {success} | SCR-33 |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| PUT | /api/v1/settings/privacy | profile-svc | {profile_visible, show_online_status, dm_requests_open} | {success, updated_at} | 400 Bad Request, 401 Unauthorized |

## API Request/Response Examples

```json
// PUT /api/v1/settings/privacy
Request: {
  "profile_visible": true,
  "show_online_status": false,
  "dm_requests_open": true
}
Response: {
  "success": true,
  "updated_at": "2026-04-13T11:00:00Z"
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| users | dating_zone | id, profile_visible, show_online_status | Privacy controls |

## DB Query Patterns

```sql
-- Update privacy settings
UPDATE users SET profile_visible = ?, show_online_status = ? WHERE id = ?;

-- Check visibility before showing profile in discovery
SELECT profile_visible FROM users WHERE id = ? AND status = 'active';
```

## Business Rules (Vietnamese)

- Khi profile_visible = false, người dùng không xuất hiện trong discovery
- Khi show_online_status = false, trạng thái online ẩn từ những người khác
- Thay đổi cài đặt ngay lập tức có hiệu lực
- Cache cài đặt 30 phút trên Redis
- Khi block một người dùng, cài đặt này không ảnh hưởng (xem SCR-36)

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Invalid Input | 400 | "Invalid privacy settings" | Show error message |
| Unauthorized | 401 | "Session expired" | Navigate to login |
| Server Error | 500 | "Failed to save settings" | Retry button |

## Navigation Guards

- Require auth token
- If suspended → SCR-39
- Back button → SCR-33

## Web Implementation Notes (Next.js 14)

- Use StateNotifier for local state of toggles before save
- Implement "Save Changes" button (not auto-save) to batch requests
- Show confirmation toast on successful save
- Add analytics for privacy setting changes
- Implement offline caching with localStorage backup

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).