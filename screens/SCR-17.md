# SCR-17: Active Friends List

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-17 |
| Group | D: Friend Management |
| Module | friend_management |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc |
| Navigation From | SCR-11 (Home/Discovery) |
| Navigation To | SCR-18 (tap room card) |

## Architecture Context

**API Gateway Flow:**
```
Browser (Web App) → API Gateway → room-svc
                                  ↓
                            MySQL: friend_rooms
                            MySQL: users
                            Redis: online_status:{user_id}
```

**Security Layer:**
- JWT validation at gateway (RS256)
- Rate limiting: 10 req/sec per user
- Redis cache: friend list (TTL 30s)

## Wireframe

```
┌─────────────────────────┐
│  ← Active Friends       │
├─────────────────────────┤
│ [Search bar]            │
├─────────────────────────┤
│ ┌─────────────────────┐ │
│ │ 👤 John             │ │
│ │ L2 Day 5/14  ⚪     │ │ ← Unread indicator
│ │ "Hi, how are you?"  │ │ ← Last msg preview (40 chars)
│ └─────────────────────┘ │
│ ┌─────────────────────┐ │
│ │ 👤 Sarah            │ │
│ │ L3 Day 9/10  ✓      │ │
│ │ "Let's talk about..." │
│ └─────────────────────┘ │
│         ...             │
├─────────────────────────┤
│ [+ New Connection]      │
├─────────────────────────┤
│ [Settings] [About]      │
└─────────────────────────┘
```

## Component Tree

```
FriendListScreen
├── AppBar
│   ├── Text("Active Friends")
│   └── IconButton(settings)
├── SearchBar
│   └── TextField(onChanged, onSubmitted)
├── ListView.builder
│   └── FriendRoomCard (itemCount, reverse=false)
│       ├── Container(onTap: navigateToChat)
│       ├── Column
│       │   ├── Row
│       │   │   ├── CircleAvatar(user.avatar_url)
│       │   │   ├── Column
│       │   │   │   ├── Text(user.nickname)
│       │   │   │   └── Text("L${level} Day ${days}/${max_days}")
│       │   │   └── Badge(unread_count > 0 ? "●" : null)
│       │   └── Text(lastMessage, maxLines: 1, overflow: ellipsis)
│       └── Divider()
└── FloatingActionButton(+ New Connection)
```

## Data Models (TypeScript)

```typescript
class FriendRoom {
  final String roomId;
  final String userId;
  final String partnerId;
  final int currentLevel;
  final int levelMinDays;
  final String status; // 'active', 'paused', 'closed'
  final DateTime lastMessageAt;
  final int unreadCount;
  final DateTime createdAt;
  final DateTime updatedAt;

  FriendRoom({
    required this.roomId,
    required this.userId,
    required this.partnerId,
    required this.currentLevel,
    required this.levelMinDays,
    required this.status,
    required this.lastMessageAt,
    required this.unreadCount,
    required this.createdAt,
    required this.updatedAt,
  });

  factory FriendRoom.fromJson(Map<String, dynamic> json) => FriendRoom(
    roomId: json['room_id'],
    userId: json['user_id'],
    partnerId: json['partner_id'],
    currentLevel: json['current_level'],
    levelMinDays: json['level_min_days'],
    status: json['status'],
    lastMessageAt: DateTime.parse(json['last_message_at']),
    unreadCount: json['unread_count'] ?? 0,
    createdAt: DateTime.parse(json['created_at']),
    updatedAt: DateTime.parse(json['updated_at']),
  );
}

class UserProfile {
  final String userId;
  final String nickname;
  final String? avatarUrl;
  final bool online;

  UserProfile({
    required this.userId,
    required this.nickname,
    this.avatarUrl,
    required this.online,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
    userId: json['user_id'],
    nickname: json['nickname'],
    avatarUrl: json['avatar_url'],
    online: json['online'] ?? false,
  );
}

class FriendListItem {
  final FriendRoom room;
  final UserProfile partner;
  final String lastMessagePreview;

  FriendListItem({
    required this.room,
    required this.partner,
    required this.lastMessagePreview,
  });
}
```

## State Management (Zustand + TanStack Query)

```typescript
final friendListProvider = useQuery hook.autoDispose<List<FriendListItem>>((ref) async {
  final authService = ref.read(authServiceProvider);
  final token = authService.getToken();

  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/rooms?status=active'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load friends');

  final List<dynamic> data = jsonDecode(response.body)['data'];
  return data.map((room) => FriendListItem(
    room: FriendRoom.fromJson(room),
    partner: UserProfile.fromJson(room['partner']),
    lastMessagePreview: _truncateMessage(room['last_message'], 40),
  )).toList();
});

final friendListSearchProvider = StateProvider<String>((ref) => '');

final filteredFriendListProvider = useQuery hook.autoDispose<List<FriendListItem>>((ref) async {
  final allFriends = await queryClient.getQueryData / useStore(friendListProvider.future);
  final searchQuery = queryClient.getQueryData / useStore(friendListSearchProvider).toLowerCase();

  if (searchQuery.isEmpty) return allFriends;

  return allFriends
    .where((item) => item.partner.nickname.toLowerCase().contains(searchQuery))
    .toList();
});

final friendListNotifierProvider = Zustand store.autoDispose<
  FriendListNotifier,
  AsyncValue<List<FriendListItem>>
>((ref) => FriendListNotifier(ref));

class FriendListNotifier extends StateNotifier<AsyncValue<List<FriendListItem>>> {
  final Ref ref;

  FriendListNotifier(this.ref) : super(const AsyncValue.loading()) {
    _loadFriends();
  }

  Future<void> _loadFriends() async {
    state = await AsyncValue.guard(() =>
      ref.read(friendListProvider.future)
    );
  }

  Future<void> refresh() => _loadFriends();
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load or refresh | Fetch from room-svc | Shimmer skeleton |
| Loaded | Data received | Sort by last_message_at DESC | Display all rooms |
| Empty | No active rooms | Show empty state | "No friends yet. Start matching!" |
| Error | API failure or timeout | Log & retry option | Error message + Retry button |
| Searching | User typed in search | Filter client-side | Filter results in real-time |
| Offline | Network unavailable | Show cached data if available | Dim UI + "Offline mode" badge |

## Actions & Events Table

| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|---|
| Tap Room Card | User tap | Next.js App Router.push | - | SCR-18 | - |
| Pull-to-Refresh | Swipe down | FriendListNotifier.refresh() | GET /api/v1/rooms?status=active | Reload | Toast: "Refresh failed" |
| Search | Text input | friendListSearchProvider.state | - | Filter locally | - |
| + New Connection | FAB tap | Next.js App Router.push | - | SCR-12 (matching) | - |
| Settings | Gear icon | Next.js App Router.push | - | SCR-13 (settings) | - |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response 200 | Error Codes |
|--------|----------|---------|---------|--------------|---|
| GET | /api/v1/rooms?status=active | room-svc | - | {\"data\": [room_obj, ...], \"count\": int} | 401, 500 |
| GET | /api/v1/users/{user_id} | profile-svc | - | {user_obj} | 404, 500 |

## API Request/Response Examples

**GET /api/v1/rooms?status=active**

Request Headers:
```
Authorization: Bearer {jwt_token}
Content-Type: application/json
```

Response 200:
```json
{
  "data": [
    {
      "room_id": "room_abc123",
      "user_id": "user_1",
      "partner_id": "user_2",
      "partner": {
        "user_id": "user_2",
        "nickname": "John",
        "avatar_url": "https://cdn.example.com/avatars/user_2.jpg",
        "online": true
      },
      "current_level": 2,
      "level_min_days": 14,
      "status": "active",
      "last_message": "Hi, how are you?",
      "last_message_at": "2026-04-13T10:30:00Z",
      "unread_count": 1,
      "created_at": "2026-04-01T08:00:00Z",
      "updated_at": "2026-04-13T10:30:00Z"
    }
  ],
  "count": 5
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| friend_rooms | dating_zone | room_id, user_id, partner_id, current_level, level_min_days, status, last_message_at, updated_at | Store room state & metadata |
| users | dating_zone | user_id, nickname, avatar_url | Partner profile display |
| messages | dating_zone | room_id, sender_id, content (last), created_at | Last message preview |

## DB Query Patterns

```sql
-- Get active rooms sorted by last activity
SELECT fr.*, u.nickname, u.avatar_url,
       (SELECT content FROM messages
        WHERE room_id = fr.room_id
        ORDER BY created_at DESC LIMIT 1) as last_message
FROM friend_rooms fr
JOIN users u ON u.user_id = fr.partner_id
WHERE fr.user_id = ? AND fr.status = 'active'
ORDER BY fr.last_message_at DESC;

-- Count unread messages
SELECT COUNT(*) as unread_count
FROM messages
WHERE room_id = ? AND recipient_id = ? AND read_at IS NULL;
```

## Business Rules

1. Danh sách hiển thị chỉ các phòng có status = 'active'
2. Sắp xếp theo last_message_at giảm dần (mới nhất trước)
3. Hiển thị tối đa 5 ký tự của user.nickname (truncate nếu dài)
4. Last message preview tối đa 40 ký tự, cắt ngắn nếu dài hơn
5. Unread indicator (●) chỉ hiển thị nếu unread_count > 0
6. Level badge hiển thị từ L1 đến L5
7. Cấp độ min_days tính từ friend_rooms.created_at, không từ level_history
8. Reload cache mỗi 30 giây nếu app ở foreground
9. Tối đa số lượng bạn bè được cấu hình từ app_config.max_friends_count
10. Pull-to-refresh cần debounce 1 giây để tránh duplicate requests
11. Tìm kiếm không phân biệt hoa thường
12. Empty state hiển thị khi no rooms, với CTA "Start matching"
13. Offline mode: hiển thị cached data với badge "Offline"

## Error Handling

| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|---------|--------|
| Unauthorized | 401 | "Phiên hết hạn. Vui lòng đăng nhập lại." | Navigate to login |
| Network timeout | - | "Không thể kết nối. Kiểm tra internet?" | Retry button |
| Server error | 500 | "Có lỗi phía máy chủ. Thử lại sau?" | Refresh button |
| No friends | - | "Chưa có bạn nào. Hãy bắt đầu kết nối!" | Navigate to matching |

## Navigation Guards

```typescript
// Next.js App Router middleware
final routerProvider = Next.js App RouterProvider(
  redirects: [
    (context, state) {
      final isAuth = ref.read(authServiceProvider).isAuthenticated;
      if (!isAuth) return '/login';

      final room = state.pathParameters['room_id'];
      if (room != null) {
        // Verify user owns this room
        final userOwnsFriendRoom = ref.read(friendListProvider).whenData(
          (friends) => friends.any((f) => f.room.roomId == room)
        );
        if (!userOwnsFriendRoom.asData?.value ?? false) return '/friends';
      }
      return null;
    }
  ],
);
```

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/friend_management/friend_list/page.tsx`

**Widgets:**
- FriendListScreen (StatelessWidget)
- FriendRoomCard (StatelessWidget)
- FriendListAppBar (StatelessWidget)

**State Management:** TanStack Query / Zustand (useQuery hook + Zustand store)

**Packages:**
- `zustand` + `@tanstack/react-query`: State management
- `http`: API calls
- `Next.js App Router`: Navigation
- `lucide-react Loader2 + tailwind animate-spin`: Loading animation

**Route:** `'/friends'`

**Animation:** Shimmer loading for skeleton, slide transition on card tap

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).