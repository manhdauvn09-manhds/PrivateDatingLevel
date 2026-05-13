# SCR-22: Level Vote

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-22 |
| Group | F: Level System |
| Module | level_system |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | SCR-18 (Chat, vote-eligible) |
| Navigation To | SCR-23 (mutual up), SCR-24 (any end), SCR-18 (back) |

## Architecture Context

```
Client → room-svc → level_votes (atomic transaction)
                  → level_history (if mutual up)
```

## Wireframe

```
┌─────────────────────────┐
│ What's Next?            │
├─────────────────────────┤
│ "Level Up"              │
│ Both agree → Level 3    │
│                         │
│ "Stay"                  │
│ Continue at Level 2     │
│                         │
│ "End Friendship"        │
│ Close room, feedback    │
├─────────────────────────┤
│ Your vote is secret     │
│ (Partner won't see it)  │
├─────────────────────────┤
│ [Submit Vote]           │
└─────────────────────────┘
```

## Component Tree

```
VoteScreen
├── Column
│   ├── Text("What's Next?")
│   ├── RadioGroup
│   │   ├── Radio("Level Up")
│   │   ├── Radio("Stay")
│   │   └── Radio("End Friendship")
│   ├── Text("Your vote is secret")
│   └── Button(SubmitVote)
```

## Data Models (TypeScript)

```typescript
enum VoteValue { up, stay, end }

class Vote {
  final String voteId;
  final String roomId;
  final String voterId;
  final VoteValue value;
  final String voteCycle;
  final DateTime createdAt;

  Vote({
    required this.voteId,
    required this.roomId,
    required this.voterId,
    required this.value,
    required this.voteCycle,
    required this.createdAt,
  });

  factory Vote.fromJson(Map<String, dynamic> json) => Vote(
    voteId: json['vote_id'],
    roomId: json['room_id'],
    voterId: json['voter_id'],
    value: VoteValue.values[json['vote_value']],
    voteCycle: json['vote_cycle'],
    createdAt: DateTime.parse(json['created_at']),
  );
}
```

## State Management (Zustand + TanStack Query)

```typescript
final voteStateProvider = StateProvider<VoteValue?>((ref) => null);

final submitVoteProvider = useQuery hook.family<void, (String, VoteValue)>((ref, params) async {
  final (roomId, voteValue) = params;
  final token = ref.read(authServiceProvider).getToken();

  final response = await http.post(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/rooms/$roomId/vote'),
    headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
    body: jsonEncode({'vote_value': voteValue.toString().split('.').last}),
  );

  if (response.statusCode != 200) throw Exception('Vote submit failed');
});
```

## States Table

| State | Condition | Behavior |
|-------|-----------|----------|
| Selecting | Option not chosen | Disable submit button |
| Selected | Option chosen | Enable submit button |
| Submitted | Vote sent | Show "Vote submitted" |

## Actions & Events Table

| Action | Trigger | Handler | API Call | Next Screen |
|--------|---------|---------|----------|-------------|
| Select Option | Tap radio | voteStateProvider.state = value | - | - |
| Submit | Tap button | submitVoteProvider | POST /api/v1/rooms/{room_id}/vote | SCR-23 or SCR-24 |

## API Endpoints Table

| Method | Endpoint | Request | Response 200 |
|--------|----------|---------|---|
| POST | /api/v1/rooms/{room_id}/vote | {vote_value: "up"|"stay"|"end"} | {status: "voted", result: "..."} |

## Database Tables

| Table | Schema | Fields |
|-------|--------|--------|
| level_votes | dating_zone | vote_id, room_id, voter_id, vote_value, vote_cycle |

## Business Rules

1. Mỗi user chỉ vote một lần mỗi cycle
2. Vote value: "up", "stay", "end"
3. Mutual up → level ++, trigger SCR-23
4. Mixed (up + stay hoặc up + end) → stay, new cycle
5. Any end → room close, trigger SCR-24
6. Vote result NOT revealed ngay, partner chỉ thấy "Partner has voted"
7. Vote cycle reset sau min_days
8. Mỗi cycle có unique vote_cycle ID

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Already voted | "Bạn đã bỏ phiếu rồi" |
| Vote failed | "Lỗi bỏ phiếu. Thử lại?" |

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/level_system/vote/page.tsx`

**Route:** `'/chat/:room_id/vote'`

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).