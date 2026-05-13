# SCR-18: Friend Room — Chat

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-18 |
| Group | E: Chat |
| Module | chat |
| Platform | Mobile (iOS/Android) + Web |
| Auth Required | JWT RS256 |
| Backend Service | chat-svc, room-svc |
| Navigation From | SCR-17 (Friends List), Notification |
| Navigation To | SCR-17 (back), SCR-19 (info), SCR-20 (icebreaker), SCR-21 (call), SCR-22 (vote), SCR-26 (L5 menu) |

## Architecture Context

**Real-time WebSocket Flow:**
```
Browser (Web App) → WebSocket → chat-svc (Gorilla WS)
                    ↓
                 Redis Pub/Sub (room:{room_id})
                    ↓
                 Partner Client

Signaling: chat-svc → DB (messages) → identity-svc (PII filter)
```

**Security Layers:**
- JWT validation at WS connection
- AES-256-GCM encryption at rest (messages table)
- PII regex + ML detection pre-save
- HMAC-SHA256 for message integrity
- Rate limit: 50 msg/min per user

## Wireframe

```
┌──────────────────────────────┐
│ ← 👤 John      L3 Day 9/14  │ ← Phone (L3+)
│            [⋯]              │
├──────────────────────────────┤
│ [PIIWarning: "real name"]    │ ← Only if PII detected
├──────────────────────────────┤
│                              │
│   Partner: "Hi there!"       │
│                              │
│     You: "Hello! How are.."  │
│                              │
│   SystemMsg: "Level Up! 🎉"  │
│                              │
├──────────────────────────────┤
│ ┌──────────────────────────┐ │
│ │ Vote: Level Up [Time: 3d]│ │ ← If eligible
│ └──────────────────────────┘ │
├──────────────────────────────┤
│ [😊] [📎] [🎮] [Send] [📞]  │ ← Level 5: Extra btn
└──────────────────────────────┘
```

## Component Tree

```
ChatScreen
├── AppBar
│   ├── BackButton
│   ├── Column
│   │   ├── Text(partner.nickname)
│   │   └── Text("L${level} Day ${days}/${min_days}")
│   ├── PhoneIcon (visible if level >= 3)
│   └── PopupMenu([Info, Report, Block])
├── Column(Padding)
│   ├── PIIWarningBanner (if pii_flagged)
│   │   └── Text("Cảnh báo: Tin nhắn chứa thông tin cá nhân")
│   └── Divider()
├── Expanded
│   └── ListView.builder (reverse: true)
│       ├── ChatBubble(partner msg)
│       │   ├── Container(alignment: topLeft)
│       │   ├── Text(content, style: partner_style)
│       │   └── Text(timestamp, small)
│       ├── ChatBubble(user msg)
│       │   ├── Container(alignment: topRight)
│       │   ├── Text(content, style: user_style)
│       │   └── Row([seen_icon, timestamp])
│       ├── SystemMessage
│       │   └── Center(Text("Partner joined", style: italic))
│       └── VoteBanner (if eligible)
│           └── Column(VoteButton, CountdownTimer)
├── ChatInputBar
│   ├── IconButton(emoji)
│   ├── TextField(onChanged: updateTyping)
│   ├── IconButton(attachments L2+)
│   └── IconButton(send)
└── Level 5 Button (if level == 5)
    └── Row([MutualReveal, DateSchedule, Commit])
```

## Data Models (TypeScript)

```typescript
class Message {
  final String messageId;
  final String roomId;
  final String senderId;
  final String recipientId;
  final String? contentEncrypted;
  final String contentType; // 'text', 'image', 'voice', 'system'
  final bool piiFlagged;
  final String? replyToId;
  final DateTime createdAt;
  final DateTime? seenAt;

  Message({
    required this.messageId,
    required this.roomId,
    required this.senderId,
    required this.recipientId,
    this.contentEncrypted,
    required this.contentType,
    required this.piiFlagged,
    this.replyToId,
    required this.createdAt,
    this.seenAt,
  });

  factory Message.fromJson(Map<String, dynamic> json) => Message(
    messageId: json['message_id'],
    roomId: json['room_id'],
    senderId: json['sender_id'],
    recipientId: json['recipient_id'],
    contentEncrypted: json['content_encrypted'],
    contentType: json['content_type'] ?? 'text',
    piiFlagged: json['pii_flagged'] ?? false,
    replyToId: json['reply_to_id'],
    createdAt: DateTime.parse(json['created_at']),
    seenAt: json['seen_at'] != null ? DateTime.parse(json['seen_at']) : null,
  );

  Map<String, dynamic> toJson() => {
    'message_id': messageId,
    'room_id': roomId,
    'sender_id': senderId,
    'recipient_id': recipientId,
    'content_encrypted': contentEncrypted,
    'content_type': contentType,
    'pii_flagged': piiFlagged,
    'reply_to_id': replyToId,
    'created_at': createdAt.toIso8601String(),
    'seen_at': seenAt?.toIso8601String(),
  };
}

class TypingNotification {
  final String roomId;
  final String userId;
  final bool isTyping;

  TypingNotification({
    required this.roomId,
    required this.userId,
    required this.isTyping,
  });
}

class VoteEligibility {
  final bool eligible;
  final DateTime? voteEligibleAt;
  final String currentVoteCycle;
  final int cycleProgress; // days elapsed

  VoteEligibility({
    required this.eligible,
    this.voteEligibleAt,
    required this.currentVoteCycle,
    required this.cycleProgress,
  });

  factory VoteEligibility.fromJson(Map<String, dynamic> json) => VoteEligibility(
    eligible: json['eligible'] ?? false,
    voteEligibleAt: json['vote_eligible_at'] != null
      ? DateTime.parse(json['vote_eligible_at'])
      : null,
    currentVoteCycle: json['current_vote_cycle'] ?? '',
    cycleProgress: json['cycle_progress'] ?? 0,
  );
}

class ChatRoomState {
  final FriendRoom room;
  final UserProfile partner;
  final List<Message> messages;
  final VoteEligibility voteEligibility;
  final bool isTyping;
  final int unreadCount;
  final bool piiBannerVisible;

  ChatRoomState({
    required this.room,
    required this.partner,
    required this.messages,
    required this.voteEligibility,
    required this.isTyping,
    required this.unreadCount,
    required this.piiBannerVisible,
  });
}
```

## State Management (Zustand + TanStack Query)

```typescript
final wsConnectionProvider = StateProvider.family<WebSocketChannel?, String>((ref, roomId) {
  return null;
});

final chatMessagesProvider = Zustand store.autoDispose.family<
  ChatMessagesNotifier,
  List<Message>,
  String
>((ref, roomId) => ChatMessagesNotifier(ref, roomId));

class ChatMessagesNotifier extends StateNotifier<List<Message>> {
  final Ref ref;
  final String roomId;
  late WebSocketChannel? _channel;

  ChatMessagesNotifier(this.ref, this.roomId) : super([]) {
    _initializeWebSocket();
    _loadInitialMessages();
  }

  void _initializeWebSocket() {
    final token = ref.read(authServiceProvider).getToken();
    final wsUrl = 'wss://api.domain/ws/rooms/$roomId?token=$token';

    _channel = WebSocketChannel.connect(Uri.parse(wsUrl));

    _channel?.stream.listen(
      (message) => _handleWebSocketEvent(jsonDecode(message)),
      onError: (e) => _handleWebSocketError(e),
      onDone: () => _handleWebSocketClose(),
    );
  }

  Future<void> _loadInitialMessages() async {
    try {
      final token = ref.read(authServiceProvider).getToken();
      final response = await http.get(
        Uri.parse('${ApiConfig.baseUrl}/api/v1/rooms/$roomId/messages?limit=50'),
        headers: {'Authorization': 'Bearer $token'},
      );

      if (response.statusCode == 200) {
        final List<dynamic> data = jsonDecode(response.body)['data'];
        state = data.map((m) => Message.fromJson(m)).toList().reversed.toList();
      }
    } catch (e) {
      // Error handled
    }
  }

  void _handleWebSocketEvent(Map<String, dynamic> event) {
    final eventType = event['type'];

    switch (eventType) {
      case 'message':
        final msg = Message.fromJson(event['data']);
        state = [msg, ...state];
        break;
      case 'message_seen':
        final msgId = event['message_id'];
        state = state.map((m) =>
          m.messageId == msgId
            ? Message(...m, seenAt: DateTime.now())
            : m
        ).toList();
        break;
      case 'typing':
        ref.read(partnerTypingProvider.notifier).state = event['is_typing'];
        break;
      case 'level_up':
        final systemMsg = Message(
          messageId: 'sys_${DateTime.now().millisecondsSinceEpoch}',
          roomId: roomId,
          senderId: 'system',
          recipientId: '',
          contentEncrypted: 'Level Up! 🎉',
          contentType: 'system',
          piiFlagged: false,
          createdAt: DateTime.now(),
        );
        state = [systemMsg, ...state];
        break;
      case 'room_closed':
        ref.read(chatScreenStateProvider.notifier).state = 'closed';
        break;
    }
  }

  void _handleWebSocketError(dynamic error) {
    // Implement reconnection logic
    Future.delayed(Duration(seconds: 5), _initializeWebSocket);
  }

  void _handleWebSocketClose() {
    Future.delayed(Duration(seconds: 2), _initializeWebSocket);
  }

  Future<void> sendMessage(String content) async {
    if (_channel == null || content.trim().isEmpty) return;

    // Client-side encryption
    final encrypted = _encryptMessage(content);

    _channel!.sink.add(jsonEncode({
      'type': 'send_message',
      'data': {
        'room_id': roomId,
        'content_encrypted': encrypted,
        'content_type': 'text',
      }
    }));

    // Optimistic update
    final tempMsg = Message(
      messageId: 'temp_${DateTime.now().millisecondsSinceEpoch}',
      roomId: roomId,
      senderId: ref.read(authServiceProvider).getCurrentUserId(),
      recipientId: '',
      contentEncrypted: encrypted,
      contentType: 'text',
      piiFlagged: false,
      createdAt: DateTime.now(),
    );
    state = [tempMsg, ...state];
  }

  void sendTypingNotification(bool isTyping) {
    _channel?.sink.add(jsonEncode({
      'type': 'typing',
      'data': {
        'room_id': roomId,
        'is_typing': isTyping,
      }
    }));
  }

  void markAsRead(String messageId) {
    _channel?.sink.add(jsonEncode({
      'type': 'message_seen',
      'data': {
        'room_id': roomId,
        'message_id': messageId,
      }
    }));
  }

  String _encryptMessage(String content) {
    // AES-256-GCM encryption
    // TODO: implement using pointycastle or equivalent
    return content; // Placeholder
  }

  @override
  void dispose() {
    _channel?.sink.close();
    super.dispose();
  }
}

final partnerTypingProvider = StateProvider.autoDispose<bool>((ref) => false);

final voteEligibilityProvider = useQuery hook.autoDispose.family<VoteEligibility, String>((ref, roomId) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/rooms/$roomId/vote-eligibility'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load vote eligibility');
  return VoteEligibility.fromJson(jsonDecode(response.body)['data']);
});

final chatScreenStateProvider = StateProvider<String>((ref) => 'active'); // 'active', 'closed'
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load | Fetch messages from API, init WS | Skeleton list |
| Connected | WS connected | Listen for events | Enable input |
| Typing | Partner typing | Debounce notification | "Partner is typing..." |
| Vote Eligible | min_days elapsed | Show vote button & countdown | Pulsing vote button |
| Vote Ineligible | min_days not elapsed | Show countdown timer | Grayed vote button + timer |
| PII Detected | Message contains PII | Flag message, show banner | Red warning banner |
| Room Closed | Room status=closed | Disable input, show closed msg | Gray out input, disable send |
| Disconnected | Network lost | Show retry option | "Connection lost" |

## Actions & Events Table

| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|---|
| Send Message | Tap send | chatMessagesNotifier.sendMessage() | WS: send_message | - | Retry queue |
| Typing | Input change | sendTypingNotification(true/false) | WS: typing | - | Debounce |
| Mark Read | Message visible | markAsRead() | WS: message_seen | - | - |
| Back | Back button | Next.js App Router.pop() | - | SCR-17 | - |
| Open Info | Tap icon | Next.js App Router.push | - | SCR-19 | - |
| Voice Call | Phone icon (L3+) | Next.js App Router.push | - | SCR-21 | Check L3 |
| Open Vote | Tap vote btn | Next.js App Router.push | - | SCR-22 | Check eligible |
| Report User | Menu > Report | POST | /api/v1/reports | Dialog | - |
| Block User | Menu > Block | POST | /api/v1/blocks | SCR-17 | - |

## WebSocket Events

**Connection URL:** `wss://api.domain/ws/rooms/{room_id}?token={jwt}`

**Incoming Events:**

```json
{
  "type": "message",
  "data": {
    "message_id": "msg_abc123",
    "room_id": "room_xyz",
    "sender_id": "user_2",
    "recipient_id": "user_1",
    "content_encrypted": "base64_encrypted_string",
    "content_type": "text",
    "pii_flagged": false,
    "created_at": "2026-04-13T11:00:00Z"
  }
}
```

```json
{
  "type": "typing",
  "data": {
    "room_id": "room_xyz",
    "user_id": "user_2",
    "is_typing": true
  }
}
```

```json
{
  "type": "message_seen",
  "data": {
    "message_id": "msg_abc123",
    "seen_at": "2026-04-13T11:01:00Z"
  }
}
```

```json
{
  "type": "level_up",
  "data": {
    "room_id": "room_xyz",
    "new_level": 3,
    "unlocked_features": ["voice_call", "stickers"]
  }
}
```

```json
{
  "type": "room_closed",
  "data": {
    "room_id": "room_xyz",
    "closed_reason": "mutual_end",
    "closed_at": "2026-04-13T11:05:00Z"
  }
}
```

**Outgoing Events:**

```json
{
  "type": "send_message",
  "data": {
    "room_id": "room_xyz",
    "content_encrypted": "base64_encrypted_string",
    "content_type": "text"
  }
}
```

```json
{
  "type": "typing",
  "data": {
    "room_id": "room_xyz",
    "is_typing": true
  }
}
```

```json
{
  "type": "message_seen",
  "data": {
    "message_id": "msg_abc123"
  }
}
```

## API Endpoints Table

| Method | Endpoint | Service | Request | Response 200 | Error Codes |
|--------|----------|---------|---------|--------------|---|
| GET | /api/v1/rooms/{room_id}/messages | chat-svc | ?limit=50&offset=0 | {data: [msg, ...]} | 401, 404, 500 |
| GET | /api/v1/rooms/{room_id}/vote-eligibility | room-svc | - | {data: eligibility_obj} | 401, 404, 500 |
| POST | /api/v1/reports | profile-svc | {room_id, reason} | {status: "created"} | 400, 401, 500 |
| POST | /api/v1/blocks | profile-svc | {user_id} | {status: "blocked"} | 400, 401, 500 |

## API Request/Response Examples

**GET /api/v1/rooms/{room_id}/messages**

Response 200:
```json
{
  "data": [
    {
      "message_id": "msg_1",
      "room_id": "room_xyz",
      "sender_id": "user_2",
      "recipient_id": "user_1",
      "content_encrypted": "encrypted_base64_string",
      "content_type": "text",
      "pii_flagged": false,
      "created_at": "2026-04-13T11:00:00Z",
      "seen_at": null
    }
  ]
}
```

**GET /api/v1/rooms/{room_id}/vote-eligibility**

Response 200:
```json
{
  "data": {
    "eligible": true,
    "vote_eligible_at": "2026-04-13T11:30:00Z",
    "current_vote_cycle": "cycle_3",
    "cycle_progress": 14
  }
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| messages | dating_zone | message_id, room_id, sender_id, recipient_id, content_encrypted, content_type, pii_flagged, reply_to_id, created_at, seen_at | Store encrypted messages |
| friend_rooms | dating_zone | room_id, current_level, level_min_days, status, created_at | Room state & level tracking |
| level_config | dating_zone | level, features_json, min_days | Feature unlock definitions |
| level_votes | dating_zone | room_id, voter_id, vote_value, vote_cycle, created_at | Vote records |

## DB Query Patterns

```sql
-- Load recent messages for room
SELECT * FROM messages
WHERE room_id = ?
ORDER BY created_at DESC
LIMIT 50;

-- Check vote eligibility
SELECT fr.created_at, lc.min_days,
       DATEDIFF(CURDATE(), fr.created_at) as days_elapsed,
       (DATEDIFF(CURDATE(), fr.created_at) >= lc.min_days) as eligible
FROM friend_rooms fr
JOIN level_config lc ON lc.level = fr.current_level
WHERE fr.room_id = ?;

-- Get last vote cycle
SELECT vote_cycle, MAX(created_at) as last_voted_at
FROM level_votes
WHERE room_id = ?
GROUP BY vote_cycle
ORDER BY created_at DESC
LIMIT 1;

-- Detect PII in messages (example)
SELECT message_id, sender_id, content_encrypted
FROM messages
WHERE room_id = ? AND pii_flagged = true
ORDER BY created_at DESC;
```

## Business Rules

1. Tin nhắn được mã hóa AES-256-GCM trước khi lưu vào DB
2. Nếu phát hiện PII (tên, email, số điện thoại), hiển thị cảnh báo & đánh dấu pii_flagged = true
3. Chỉ hiển thị vote button nếu current_level_min_days <= days_elapsed
4. Countdown timer hiển thị thời gian còn lại để đủ điều kiện bỏ phiếu
5. Nếu partner đang nhập, hiển thị "Partner đang nhập..." (debounce 3 giây)
6. Tin nhắn được đánh dấu "Seen" khi visible trên màn hình >= 1 giây
7. Reply feature (swipe left) chỉ khả dụng từ Level 2+
8. Stickers chỉ khả dụng từ Level 2+
9. Voice call button chỉ hiển thị nếu level >= 3
10. Level 5 button (Mutual Reveal, Date, Commit) chỉ hiển thị nếu level = 5
11. Nếu room closed, disable input, show "Room đã đóng"
12. Rate limit: 50 tin nhắn/phút per user
13. Auto-reconnect WS nếu disconnect, max 5 lần retry với exponential backoff
14. Typing notification gửi mỗi 1 giây, cancel nếu không nhập trong 3 giây

## Error Handling

| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|---------|--------|
| WS disconnect | - | "Mất kết nối. Đang kết nối lại..." | Auto-reconnect |
| Message send failed | 429 | "Tin nhắn gửi quá nhanh. Đợi chút." | Retry queue |
| Encryption error | 500 | "Không thể mã hóa tin nhắn. Thử lại?" | Retry button |
| PII detected | 400 | "Tin nhắn chứa thông tin cá nhân. Không gửi được." | Keep draft in input |
| Room closed | - | "Phòng đã đóng. Không thể gửi tin." | Disable input |
| Room not found | 404 | "Không tìm thấy phòng. Quay lại?" | Navigate to SCR-17 |

## Navigation Guards

```typescript
final chatScreenGuard = Next.js App RouterProvider(
  redirects: [
    (context, state) {
      final roomId = state.pathParameters['room_id'];
      if (roomId == null) return '/friends';

      // Verify room belongs to current user
      final friends = ref.read(friendListProvider);
      final ownsRoom = friends.whenData(
        (list) => list.any((item) => item.room.roomId == roomId)
      ).asData?.value ?? false;

      if (!ownsRoom) return '/friends';
      return null;
    }
  ],
);
```

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/chat/chat_room/page.tsx`

**Widgets:**
- ChatRoomScreen (StatelessWidget)
- ChatBubble (StatelessWidget)
- SystemMessage (StatelessWidget)
- PIIWarningBanner (StatelessWidget)
- ChatInputBar (StatefulWidget)
- VoteBanner (StatelessWidget)

**State Management:** TanStack Query / Zustand (Zustand store for messages, WebSocket)

**Packages:**
- `web_socket_channel`: WebSocket communication
- `zustand` + `@tanstack/react-query`: State management
- `http`: HTTP requests
- `@tanstack/react-query + zustand`: TanStack Query / Zustand integration
- `pointycastle`: AES-256-GCM encryption
- `framer-motion`: Confetti, typing animation
- `visibility_detector`: Detect message visibility for mark-as-read

**Route:** `'/chat/:room_id'`

**Animation:**
- Message slide-in animation
- Typing indicator pulse
- Vote button pulsing (when eligible)

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).