# SCR-36: Block List

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-36 |
| Group | Module H: Settings |
| Module | Module H: Settings |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 |
| Backend Service | profile-svc |
| Navigate From | SCR-33 |
| Navigate To | SCR-33 (back) |

## Architecture Context

**API Gateway**: Kong
**Backend Service**: profile-svc (manages blocks)
**Cache Layer**: Redis 7.x — blocked users set (set per user)
**Security**: JWT RS256, blocks enforced in discovery/search queries
**Database**: dating_zone.user_blocks (user_id, blocked_user_id, reason, created_at)

## Wireframe

```
┌─────────────────────────────┐
│  Block List                 │
│  ← Back                     │
├─────────────────────────────┤
│  You have blocked 3 users   │
│  [Clear All Blocks]         │
├─────────────────────────────┤
│  👤 @alice                  │
│  Avatar: [img]              │
│  Blocked: 2 weeks ago       │
│  [Unblock]                  │
│                             │
│  👤 @bob                    │
│  Avatar: [img]              │
│  Blocked: 1 month ago       │
│  [Unblock]                  │
│                             │
│  👤 @charlie                │
│  Avatar: [img]              │
│  Blocked: 3 days ago        │
│  [Unblock]                  │
├─────────────────────────────┤
│  ← Home  Notif  Profile →   │
└─────────────────────────────┘
```

## Component Tree (React)

```
BlockListScreen
├── Scaffold
│   ├── AppBar ("Block List")
│   ├── Column
│   │   ├── Header (count + clear all)
│   │   ├── ListView.builder
│   │   │   └── BlockedUserTile
│   │   │       ├── Avatar
│   │   │       ├── Column (nickname, blocked date)
│   │   │       └── ElevatedButton (Unblock)
│   │   └── EmptyState (if no blocks)
│   └── BottomNav component (md:hidden)
```

## Data Models (TypeScript)

```typescript
// block_record.ts
class BlockRecord {
  final String blockId;
  final String userId;
  final String blockedUserId;
  final String? blockedNickname;
  final String? blockedAvatarUrl;
  final String? reason;
  final DateTime createdAt;

  const BlockRecord({
    required this.blockId,
    required this.userId,
    required this.blockedUserId,
    this.blockedNickname,
    this.blockedAvatarUrl,
    this.reason,
    required this.createdAt,
  });

  factory BlockRecord.fromJson(Map<String, dynamic> json) {
    return BlockRecord(
      blockId: json['block_id'],
      userId: json['user_id'],
      blockedUserId: json['blocked_user_id'],
      blockedNickname: json['blocked_nickname'],
      blockedAvatarUrl: json['blocked_avatar_url'],
      reason: json['reason'],
      createdAt: DateTime.parse(json['created_at']),
    );
  }
}
```

## State Management (TanStack Query / Zustand)

```typescript
// block_list.store.ts
final blockListProvider = Zustand store<
    BlockListNotifier,
    AsyncValue<List<BlockRecord>>>((ref) {
  final repository = queryClient.getQueryData / useStore(userRepositoryProvider);
  return BlockListNotifier(repository);
});

class BlockListNotifier extends StateNotifier<AsyncValue<List<BlockRecord>>> {
  final UserRepository _repository;

  BlockListNotifier(this._repository) : super(const AsyncValue.loading()) {
    fetchBlockedUsers();
  }

  Future<void> fetchBlockedUsers() async {
    try {
      final blocks = await _repository.getBlockedUsers();
      state = AsyncValue.data(blocks);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> unblock(String blockedUserId) async {
    try {
      await _repository.unblockUser(blockedUserId);
      state.whenData((list) {
        final updated = list.where((b) => b.blockedUserId != blockedUserId).toList();
        state = AsyncValue.data(updated);
      });
    } catch (e) {
      rethrow;
    }
  }

  Future<void> clearAllBlocks() async {
    try {
      await _repository.clearAllBlocks();
      state = const AsyncValue.data([]);
    } catch (e) {
      rethrow;
    }
  }
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Init | Fetch block list | Skeleton loaders |
| Loaded | Success | Display blocks | List visible |
| Empty | No blocks | Show empty state | "No blocked users" |
| Unblocking | User unblocks | Call API | Item loading state |
| Unblocked | Success | Remove item | Item fades out |
| Error | API error | Show error | Retry button |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Fetch Block List | Screen load | GET /api/v1/blocks | BlockRecord[] | - |
| Unblock User | User taps unblock | DELETE /api/v1/blocks/{blocked_user_id} | {success} | Refresh list |
| Clear All | User taps + confirm | DELETE /api/v1/blocks/all | {success} | Empty state |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| GET | /api/v1/blocks | profile-svc | - | {blocks: BlockRecord[]} | 401 Unauthorized |
| DELETE | /api/v1/blocks/{blocked_user_id} | profile-svc | - | {success: true} | 404 Not Found, 401 Unauthorized |
| DELETE | /api/v1/blocks/all | profile-svc | - | {success: true, count: int} | 401 Unauthorized |

## API Request/Response Examples

```json
// GET /api/v1/blocks
{
  "blocks": [
    {
      "block_id": "block_001",
      "user_id": "user_001",
      "blocked_user_id": "user_alice",
      "blocked_nickname": "alice",
      "blocked_avatar_url": "https://...",
      "reason": "Harassment",
      "created_at": "2026-03-15T10:30:00Z"
    }
  ]
}

// DELETE /api/v1/blocks/user_alice
{ "success": true }
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| user_blocks | dating_zone | user_id, blocked_user_id, reason, created_at | Block list records |
| users | dating_zone | id, nickname, avatar_url | Blocked user info |

## DB Query Patterns

```sql
-- Get all blocks for user
SELECT ub.*, u.nickname, u.avatar_url
FROM user_blocks ub
JOIN users u ON u.id = ub.blocked_user_id
WHERE ub.user_id = ? ORDER BY ub.created_at DESC;

-- Check if user is blocked (in discovery query)
SELECT EXISTS(SELECT 1 FROM user_blocks WHERE user_id = ? AND blocked_user_id = ?) AS is_blocked;

-- Unblock
DELETE FROM user_blocks WHERE user_id = ? AND blocked_user_id = ?;
```

## Business Rules (Vietnamese)

- Người dùng bị block không thể gửi message, friend request
- Người dùng bị block không xuất hiện trong discovery/search của blocker
- Unblock: xóa immediately, không có thời gian chờ
- Clear all blocks: yêu cầu xác nhận
- Blocks được cache trên Redis set (key: blocks:{user_id})
- Một người dùng có thể block nhiều người, không giới hạn

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Not Found | 404 | "User not in block list" | Refresh list |
| Unauthorized | 401 | "Session expired" | Login |
| Server Error | 500 | "Failed to unblock" | Retry |

## Navigation Guards

- Require auth
- If suspended → SCR-39
- Back → SCR-33

## Web Implementation Notes (Next.js 14)

- Implement unblock confirmation dialog
- Implement "Clear All" confirmation dialog (2 buttons)
- Show toast on successful unblock
- Animate list item removal
- Add haptic feedback on unblock

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).