# SCR-15: Incoming Requests

## Meta
| Key | Value |
|-----|-------|
| **Screen ID** | SCR-15 |
| **Group** | Module D: Friend Management |
| **Module** | Module D: Friend Management & Rooms |
| **Platform** | Web (Responsive, PWA-ready) |
| **Auth Required** | Yes |
| **Service** | room-svc |
| **Nav From** | Bottom nav (Friends tab) |
| **Nav To** | SCR-12 (tap profile), SCR-20 (on accept) |

## Architecture Context
- **API Gateway**: HTTPS / WSS
- **Backend Service**: Room Service (Go/Fiber)
- **Cache Layer**: Redis (incoming_requests:{user_id})
- **Real-time**: WebSocket for new request notifications

## Wireframe
```
┌──────────────────────────┐
│ Incoming Requests        │
│                          │
│ ╔══════════════════════╗  │
│ ║ [Avatar] Sophia Lee  ║  │
│ ║ "Hi! Let's chat..."  ║  │
│ ║ 2 hours ago          ║  │
│ ║                      ║  │
│ ║ [✓ Accept] [✗ Decline║  │
│ ║ [View Profile]       ║  │
│ ╚══════════════════════╝  │
│                          │
│ ╔══════════════════════╗  │
│ ║ [Avatar] Emma Wilson ║  │
│ ║ "Hi there!"          ║  │
│ ║ 5 hours ago          ║  │
│ ║                      ║  │
│ ║ [✓ Accept] [✗ Decline║  │
│ ║ [View Profile]       ║  │
│ ╚══════════════════════╝  │
│                          │
│ Empty state:             │
│ "No incoming requests"   │
│                          │
└──────────────────────────┘
```

## Component Tree
```
IncomingRequestsScreen
├── div with safe-area-inset padding
├── main element with overflow-y-auto
│   └── div with grid/flex layout
│       ├── TopBar component
│       │   └── Text ("Incoming Requests")
│       └── div with grid/flex layout
│           └── RequestCard[]
│               ├── Container
│               │   ├── Row
│               │   │   ├── CircleAvatar (avatar)
│               │   │   └── Column
│               │   │       ├── Text (nickname)
│               │   │       ├── Text (intro message - truncated)
│               │   │       └── Text (time - "2 hours ago")
│               │   └── Row (action buttons)
│               │       ├── ElevatedButton ("✓ Accept")
│               │       │   └── onPressed: acceptRequest()
│               │       ├── OutlinedButton ("✗ Decline")
│               │       │   └── onPressed: declineRequest()
│               │       └── TextButton ("View")
│               │           └── onPressed: viewProfile()
│               └── Divider
└── EmptyStateWidget (if no requests)
```

## Data Models (TypeScript)
```typescript
class IncomingRequest {
  final String requestId;
  final String fromUserId;
  final String pseudoId;
  final String nickname;
  final String? avatarUrl;
  final String? introMessage;
  final DateTime sentAt;
  final bool isRead;

  IncomingRequest({
    required this.requestId,
    required this.fromUserId,
    required this.pseudoId,
    required this.nickname,
    this.avatarUrl,
    this.introMessage,
    required this.sentAt,
    required this.isRead,
  });

  factory IncomingRequest.fromJson(Map<String, dynamic> json) {
    return IncomingRequest(
      requestId: json['request_id'],
      fromUserId: json['from_user_id'],
      pseudoId: json['pseudo_id'],
      nickname: json['nickname'],
      avatarUrl: json['avatar_url'],
      introMessage: json['intro_message'],
      sentAt: DateTime.parse(json['sent_at']),
      isRead: json['is_read'] ?? false,
    );
  }
}

class IncomingRequestsResponse {
  final List<IncomingRequest> requests;
  final int totalCount;

  IncomingRequestsResponse({
    required this.requests,
    required this.totalCount,
  });

  factory IncomingRequestsResponse.fromJson(Map<String, dynamic> json) {
    return IncomingRequestsResponse(
      requests: (json['requests'] as List)
          .map((r) => IncomingRequest.fromJson(r))
          .toList(),
      totalCount: json['total_count'],
    );
  }
}
```

## State Management (Zustand + TanStack Query)
```typescript
final incomingRequestsProvider = useQuery hook<IncomingRequestsResponse>((ref) async {
  final roomService = queryClient.getQueryData / useStore(roomServiceProvider);
  return roomService.getIncomingRequests();
});

final handleRequestProvider = useQuery hook.family<void, Map<String, dynamic>>((ref, params) async {
  final roomService = queryClient.getQueryData / useStore(roomServiceProvider);
  final action = params['action']; // 'accept' or 'decline'
  final requestId = params['request_id'];

  if (action == 'accept') {
    await roomService.acceptFriendRequest(requestId);
  } else if (action == 'decline') {
    await roomService.declineFriendRequest(requestId);
  }

  // Invalidate cache to refresh list
  queryClient.invalidateQueries(incomingRequestsProvider);
});

final incomingRequestCountProvider = useQuery hook<int>((ref) async {
  final requests = await queryClient.getQueryData / useStore(incomingRequestsProvider.future);
  return requests.totalCount;
});
```

## States
| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Screen enter | Fetch incoming requests | Loading spinner |
| Loaded | Requests fetched | Display list | Requests visible |
| Empty | No requests | Show empty state | "No incoming requests" message |
| Accepting | User taps Accept | POST accept, create room | Loading on button, then remove card |
| Declining | User taps Decline | POST decline, mark as declined | Loading, then remove card |
| Error | API error | Show error message | Error toast |

## Actions & Events
| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|----------------|
| Load Requests | Screen enter | Fetch from API | GET /api/v1/friend-requests/incoming | - | Show error, allow retry |
| Accept Request | Tap "Accept" | acceptRequest() | POST /api/v1/friend-requests/{id}/accept | SCR-20 (room) | Show error toast |
| Decline Request | Tap "Decline" | declineRequest() | POST /api/v1/friend-requests/{id}/decline | SCR-15 (refresh) | Show error toast |
| View Profile | Tap "View" | Navigate to preview | - | SCR-12 | - |
| Mark as Read | Tap card | Mark request read | PATCH /api/v1/friend-requests/{id}/mark-read | - | Silently fail |

## API Endpoints
| Method | Endpoint | Service | Request Body | Response (200) | Error Codes |
|--------|----------|---------|-------------|----------------|-------------|
| GET | /api/v1/friend-requests/incoming | room-svc | - | IncomingRequestsResponse | 401, 502 |
| POST | /api/v1/friend-requests/{id}/accept | room-svc | Empty | {status: accepted, room_id: id} | 400, 401, 502 |
| POST | /api/v1/friend-requests/{id}/decline | room-svc | Empty | {status: declined} | 400, 401, 502 |
| PATCH | /api/v1/friend-requests/{id}/mark-read | room-svc | Empty | {is_read: true} | 400, 401, 502 |

## API Request/Response Examples
```json
// GET /api/v1/friend-requests/incoming
// Response 200:
{
  "requests": [
    {
      "request_id": "req_abc123",
      "from_user_id": "usr_xyz789",
      "pseudo_id": "pseu_xyz789",
      "nickname": "SophiaLee",
      "avatar_url": "https://s3.amazonaws.com/avatars/...",
      "intro_message": "Hi! I love coding and gaming too. Let's chat!",
      "sent_at": "2026-04-13T10:30:00Z",
      "is_read": false
    }
  ],
  "total_count": 5
}

// POST /api/v1/friend-requests/{id}/accept
// Response 200:
{
  "status": "accepted",
  "room_id": "room_abc123",
  "level": 1
}

// POST /api/v1/friend-requests/{id}/decline
// Response 200:
{
  "status": "declined"
}
```

## Database Tables
| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| friend_requests | dating_zone | id, from_user_id, to_user_id, status, intro_message, created_at | Store requests |
| friend_rooms | dating_zone | id, user1_id, user2_id, level, created_at | Create room on accept |
| users | dating_zone | id, nickname, avatar_url | Display user info |

## DB Query Patterns
```sql
-- Get incoming requests
SELECT fr.id as request_id, fr.from_user_id, u.nickname, u.avatar_url, fr.intro_message, fr.created_at as sent_at
FROM dating_zone.friend_requests fr
JOIN dating_zone.users u ON fr.from_user_id = u.id
WHERE fr.to_user_id = ? AND fr.status = 'pending'
ORDER BY fr.created_at DESC
LIMIT 50;

-- Accept request: create friend_room
INSERT INTO dating_zone.friend_rooms (user1_id, user2_id, level, created_at)
VALUES (?, ?, 1, NOW());

-- Mark request as accepted
UPDATE dating_zone.friend_requests SET status = 'accepted', updated_at = NOW()
WHERE id = ?;
```

## Business Rules
1. Hiển thị danh sách yêu cầu kết bạn đang chờ xử lý
2. Mỗi yêu cầu có tùy chọn: Chấp nhận / Từ chối / Xem Hồ Sơ
3. Khi chấp nhận, tạo friend_room ở Level 1
4. Khi từ chối, đánh dấu request là "declined", không hiển thị lại
5. Hiển thị thời gian gửi yêu cầu (ví dụ: "2 hours ago")
6. Hiển thị tin nhắn giới thiệu (tối đa 100 ký tự, cắt ngắn với "...")
7. Đánh dấu yêu cầu là đã đọc khi người dùng xem
8. Hỗ trợ thông báo push cho yêu cầu mới

## Error Handling
| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|-------------------|--------|
| Accept Failed | 400 | "Không thể chấp nhận. Thử lại?" | Show error toast, allow retry |
| Decline Failed | 400 | "Không thể từ chối. Thử lại?" | Show error toast, allow retry |
| Network Error | 502 | "Mất kết nối. Thử lại?" | Show retry button |
| Not Authenticated | 401 | "Vui lòng đăng nhập lại" | Redirect to SCR-03 |

## Navigation Guards
```typescript
// No specific guards, but check if user authenticated
Route segment (file-based)(
  path: '/friend-requests/incoming',
  builder: (context, state) => const IncomingRequestsScreen(),
),
```

## Web Implementation Notes (Next.js 14)
- **File**: src/app/friends/incoming_requests/page.tsx
- **Widgets**: ListView, Card, ElevatedButton, OutlinedButton, Image (next/image)
- **State**: incomingRequestsProvider, handleRequestProvider
- **Packages**: @tanstack/react-query + zustand, next/image, timeago
- **Route**: Next.js App Router path: '/friend-requests/incoming'
- **Animation**: Slide out animation when accepting/declining
- **Real-time**: WebSocket listener for new incoming requests
- **Notifications**: Firebase Cloud Messaging for push notifications

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).