# SCR-11: Home / AI Suggestions

## Meta
| Key | Value |
|-----|-------|
| **Screen ID** | SCR-11 |
| **Group** | Module C: Discovery |
| **Module** | Module C: Discovery & Suggestions |
| **Platform** | Web (Responsive, PWA-ready) |
| **Auth Required** | Yes |
| **Service** | matching-svc, room-svc |
| **Nav From** | SCR-01, SCR-03, SCR-04, SCR-10 |
| **Nav To** | SCR-12 (tap card), SCR-15/16 (friend icons), SCR-33/38/40 (menu) |

## Architecture Context
- **API Gateway**: HTTPS / WSS
- **Backend Service**: Matching Service (Go/Fiber - AI engine), Room Service (Go/Fiber)
- **Cache Layer**: Redis (suggestions:{user_id} TTL 5min, online_status, active_friends_count)
- **Security**: PII filter on display names, ML-based content filtering

## Wireframe
```
┌──────────────────────────┐
│ PrivateLevelUp           │ (header)
│ [☰] [🔍] [⚙️]           │
│                          │
│ Active Friends (row)     │
│ [👤] [👤] [👤] [→]     │
│                          │
│ --- Suggested For You --- │
│                          │
│ ╔══════════════════════╗  │
│ ║  [Avatar]           ║  │
│ ║  Sophia Lee          ║  │
│ ║  85% Compatible      ║  │
│ ║  🎮 Coding, Gaming   ║  │
│ ║                      ║  │
│ ║  [♡] [✓] [✗]       ║  │
│ ╚══════════════════════╝  │
│                          │
│ ╔══════════════════════╗  │
│ ║  [Avatar]           ║  │
│ ║  Emma Wilson         ║  │
│ ║  82% Compatible      ║  │
│ ║  🎨 Art, Travel      ║  │
│ ║                      ║  │
│ ║  [♡] [✓] [✗]       ║  │
│ ╚══════════════════════╝  │
│                          │
│ ┌─────────────────────┐   │
│ │ Home │Friends │Notif│   │
│ └─────────────────────┘   │
│                          │
└──────────────────────────┘
```

## Component Tree
```
HomeScreen
├── div with safe-area-inset padding
├── main element with overflow-y-auto
│   └── div with grid/flex layout
│       ├── TopBar component
│       │   ├── Title ("Suggestions")
│       │   ├── MenuButton (⚙️)
│       │   └── FilterButton (🔍)
│       ├── ActiveFriendsList (horizontal)
│       │   ├── Text ("Active Friends")
│       │   └── HorizontalScrollView
│       │       └── FriendChip[] (each: avatar + online indicator)
│       └── SuggestionCards (vertical)
│           └── SuggestionCard[]
│               ├── button / Link
│               │   └── Container
│               │       ├── Image (next/image) (avatar)
│               │       ├── Column
│               │       │   ├── Text (nickname)
│               │       │   ├── Text (compatibility %)
│               │       │   └── Chip[] (interests)
│               │       └── ActionButtons
│               │           ├── IconButton (like)
│               │           ├── IconButton (accept)
│               │           └── IconButton (skip)
│               └── onTap: navigateToProfile()
└── BottomNav component (md:hidden)
    ├── NavItem (Home)
    ├── NavItem (Friends)
    ├── NavItem (Notifications)
    └── NavItem (Profile)
```

## Data Models (TypeScript)
```typescript
class SuggestionCard {
  final String pseudoId;
  final String nickname;
  final int compatibilityScore; // 0-100
  final List<Interest> sharedInterests;
  final String? avatarUrl;
  final int? age;

  SuggestionCard({
    required this.pseudoId,
    required this.nickname,
    required this.compatibilityScore,
    required this.sharedInterests,
    this.avatarUrl,
    this.age,
  });

  factory SuggestionCard.fromJson(Map<String, dynamic> json) {
    return SuggestionCard(
      pseudoId: json['pseudo_id'],
      nickname: json['nickname'],
      compatibilityScore: json['compatibility_score'],
      sharedInterests: (json['shared_interests'] as List)
          .map((i) => Interest.fromJson(i))
          .toList(),
      avatarUrl: json['avatar_url'],
      age: json['age'],
    );
  }
}

class ActiveFriend {
  final String userId;
  final String nickname;
  final String? avatarUrl;
  final bool isOnline;

  ActiveFriend({
    required this.userId,
    required this.nickname,
    this.avatarUrl,
    required this.isOnline,
  });
}

class SuggestionsResponse {
  final List<SuggestionCard> suggestions;
  final int totalCount;

  SuggestionsResponse({
    required this.suggestions,
    required this.totalCount,
  });

  factory SuggestionsResponse.fromJson(Map<String, dynamic> json) {
    return SuggestionsResponse(
      suggestions: (json['suggestions'] as List)
          .map((s) => SuggestionCard.fromJson(s))
          .toList(),
      totalCount: json['total_count'],
    );
  }
}
```

## State Management (Zustand + TanStack Query)
```typescript
final suggestionsProvider = useQuery hook<SuggestionsResponse>((ref) async {
  final matchingService = queryClient.getQueryData / useStore(matchingServiceProvider);
  return matchingService.getSuggestions(limit: 20);
});

final activeFriendsProvider = useQuery hook<List<ActiveFriend>>((ref) async {
  final roomService = queryClient.getQueryData / useStore(roomServiceProvider);
  return roomService.getActiveFriends();
});

final suggestionCacheProvider = Provider<SuggestionsResponse?>((ref) {
  // Cached suggestions with 5min TTL
  // Implemented via Redis: suggestions:{user_id}
  return null;
});

final refreshSuggestionsProvider = useQuery hook<void>((ref) async {
  // Manual refresh of suggestions
  queryClient.invalidateQueries(suggestionsProvider);
});
```

## States
| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load | Fetch suggestions + active friends | Loading spinner |
| Loaded | Data fetched | Display cards and friends row | Cards visible, swipeable |
| Refreshing | Pull-to-refresh | Re-fetch suggestions | Loading indicator at top |
| Empty | No suggestions | Show empty state message | "No more suggestions" message |
| Liking | User swipes right | Save action, move to next | Card slides out, next appears |
| Skipping | User swipes left | Discard, move to next | Card slides out, next appears |
| Error | API error | Show retry option | Error message + retry button |

## Actions & Events
| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|----------------|
| Load Suggestions | Screen enter | Fetch from API/cache | GET /api/v1/suggestions | - | Show error, allow retry |
| Load Active Friends | Screen enter | Fetch online friends | GET /api/v1/friend-rooms/active | - | Silently fail, show empty |
| Tap Card | User taps profile | Navigate to preview | - | SCR-12 | - |
| Swipe Right (Like) | User swipes right | Send implicit interest signal | POST /api/v1/interactions/like | - | Save locally, sync later |
| Swipe Left (Skip) | User swipes left | Record skip | POST /api/v1/interactions/skip | - | Save locally, sync later |
| Pull-to-Refresh | User swipes down | Clear cache, re-fetch | GET /api/v1/suggestions | - | Show error, allow retry |
| Tap Friend Icon | User taps active friend | View friend room | - | SCR-20 (friend room) | - |
| Filter Button | Tap filter icon | Open filter modal | - | SCR-13 | - |

## API Endpoints
| Method | Endpoint | Service | Request Body | Response (200) | Error Codes |
|--------|----------|---------|-------------|----------------|-------------|
| GET | /api/v1/suggestions | matching-svc | limit, offset, filters (query) | SuggestionsResponse | 401, 502 |
| GET | /api/v1/friend-rooms/active | room-svc | - | List<ActiveFriend> | 401, 502 |
| POST | /api/v1/interactions/like | matching-svc | to_user_id | {status: recorded} | 401, 400, 502 |
| POST | /api/v1/interactions/skip | matching-svc | to_user_id | {status: recorded} | 401, 400, 502 |

## API Request/Response Examples
```json
// GET /api/v1/suggestions?limit=20
// Headers: Authorization: Bearer {jwt_token}
// Response 200:
{
  "suggestions": [
    {
      "pseudo_id": "pseu_xyz789",
      "nickname": "SophiaLee",
      "compatibility_score": 85,
      "shared_interests": [
        {"id": "int_1", "name": "Programming"},
        {"id": "int_4", "name": "Gaming"}
      ],
      "avatar_url": "https://s3.amazonaws.com/avatars/...",
      "age": 26
    }
  ],
  "total_count": 120
}

// GET /api/v1/friend-rooms/active
// Response 200:
{
  "friends": [
    {
      "user_id": "usr_abc123",
      "nickname": "JohnDoe",
      "avatar_url": "https://...",
      "is_online": true
    }
  ]
}

// POST /api/v1/interactions/like
{
  "to_user_id": "usr_xyz789"
}
// Response 200:
{
  "status": "recorded"
}
```

## Database Tables
| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| users | dating_zone | id, nickname, avatar_url, pref_age_min, pref_age_max, pref_gender | Display profile info |
| user_interests | dating_zone | user_id, interest_id | Fetch user interests |
| friend_rooms | dating_zone | id, user1_id, user2_id, level, created_at, updated_at | Check active friends |
| suggestions | dating_zone | id, user_id, suggested_user_id, score, created_at | AI cache |

## DB Query Patterns
```sql
-- Get suggestions (from cache table or computed live)
SELECT u.id, u.nickname, u.avatar_url, s.compatibility_score, s.suggested_user_id
FROM dating_zone.suggestions s
JOIN dating_zone.users u ON s.suggested_user_id = u.id
WHERE s.user_id = ? AND s.created_at > DATE_SUB(NOW(), INTERVAL 5 MINUTE)
ORDER BY s.compatibility_score DESC
LIMIT 20;

-- Get active friends (online status from Redis, last checked < 1 min)
SELECT u.id, u.nickname, u.avatar_url FROM dating_zone.friend_rooms fr
JOIN dating_zone.users u ON (u.id = fr.user2_id OR u.id = fr.user1_id)
WHERE (fr.user1_id = ? OR fr.user2_id = ?)
AND fr.level >= 1
AND u.id != ?
LIMIT 10;
```

## Business Rules
1. Gợi ý được tính toán bởi AI dựa trên tương thích (độ tuổi, giới tính, sở thích chung)
2. Cache gợi ý trong Redis với TTL 5 phút để giảm tải DB
3. Hiển thị 20 gợi ý tại một thời điểm, hỗ trợ phân trang
4. Active friends được lấy từ friend_rooms level >= 1 và online status từ Redis
5. Hiển thị tỷ lệ tương thích (0-100%)
6. Hiển thị sở thích chung (tối đa 3)
7. Tất cả tên hiển thị phải được lọc PII
8. Hỗ trợ lọc (tuổi, giới tính, sở thích) → gọi SCR-13 filter
9. Pull-to-refresh làm mất hiệu lực cache, re-fetch từ API
10. Ghi lại tương tác (like/skip) để huấn luyện mô hình AI

## Error Handling
| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|-------------------|--------|
| Not Authenticated | 401 | "Vui lòng đăng nhập lại" | Redirect to SCR-03 |
| No Suggestions | 200 + empty | "Không có gợi ý mới. Thử lại sau" | Show empty state |
| Network Error | 502 | "Lỗi kết nối. Thử lại?" | Show retry button |
| Rate Limited | 429 | "Bạn xem quá nhiều. Chờ chút" | Disable refresh for 60s |

## Navigation Guards
```typescript
// Check if user profile is complete
Route segment (file-based)(
  path: '/home',
  builder: (context, state) => const HomeScreen(),
  redirect: (context, state) async {
    final profile = await ref.read(userProfileProvider.future);

    // If profile incomplete, redirect to profile setup
    if (!profile.isComplete) {
      return '/profile/step1';
    }

    return null;
  },
),
```

## Web Implementation Notes (Next.js 14)
- **File**: src/app/home/home/page.tsx
- **Widgets**: TopBar component, button / Link, Image (next/image), BottomNav component (md:hidden), Card
- **State**: suggestionsProvider, activeFriendsProvider
- **Packages**: @tanstack/react-query + zustand, next/image, smooth_page_indicator
- **Route**: Next.js App Router path: '/home'
- **Animation**: Card swipe using framer-motion drag widget, smooth transitions
- **Caching**: Use next/image built-in cache for images, Redis for suggestions
- **Pull-to-Refresh**: pull-to-refresh hook (mobile) / button (desktop) widget wrapping main element with overflow-y-auto

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).