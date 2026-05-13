# SCR-19: Level Overview

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-19 |
| Group | E: Chat |
| Module | chat |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc |
| Navigation From | SCR-18 (Chat) |
| Navigation To | SCR-18 (back) |

## Architecture Context

```
Client → room-svc → MySQL (friend_rooms, level_config, level_history)
```

## Wireframe

```
┌─────────────────────────┐
│ ← Level Overview        │
├─────────────────────────┤
│ Current: Level 3        │
│ Days: 9/14              │
│ ████████░░ 64%          │
├─────────────────────────┤
│ Unlocked Features:      │
│ ✓ Voice Call            │
│ ✓ Stickers              │
│ ○ Mutual Reveal (L5)    │
├─────────────────────────┤
│ History:                │
│ Level 1 → 2026-04-01    │
│ Level 2 → 2026-04-08    │
│ Level 3 → 2026-04-13    │
├─────────────────────────┤
│ [Back to Chat]          │
└─────────────────────────┘
```

## Component Tree

```
LevelOverviewScreen
├── AppBar
│   └── Text("Level Overview")
├── Column
│   ├── Card
│   │   └── Column
│   │       ├── Text("Current: Level ${level}")
│   │       ├── Text("Days: ${days}/${min_days}")
│   │       └── LinearProgressIndicator(progress)
│   ├── Card
│   │   └── Column
│   │       ├── Text("Unlocked Features:")
│   │       └── ListView
│   │           └── Row([Icon, Text(feature)])
│   └── Card
│       └── Column
│           ├── Text("History:")
│           └── ListView
│               └── Row([Level, Date])
└── Button([Back])
```

## Data Models (TypeScript)

```typescript
class LevelConfig {
  final int level;
  final int minDays;
  final List<String> features;
  final String description;

  LevelConfig({
    required this.level,
    required this.minDays,
    required this.features,
    required this.description,
  });

  factory LevelConfig.fromJson(Map<String, dynamic> json) => LevelConfig(
    level: json['level'],
    minDays: json['min_days'],
    features: List<String>.from(json['features_json'] ?? []),
    description: json['description'] ?? '',
  );
}

class LevelHistory {
  final String historyId;
  final String roomId;
  final int fromLevel;
  final int toLevel;
  final DateTime progressedAt;
  final String reason; // 'mutual_vote', 'initial'

  LevelHistory({
    required this.historyId,
    required this.roomId,
    required this.fromLevel,
    required this.toLevel,
    required this.progressedAt,
    required this.reason,
  });

  factory LevelHistory.fromJson(Map<String, dynamic> json) => LevelHistory(
    historyId: json['history_id'],
    roomId: json['room_id'],
    fromLevel: json['from_level'],
    toLevel: json['to_level'],
    progressedAt: DateTime.parse(json['progressed_at']),
    reason: json['reason'],
  );
}

class LevelOverviewData {
  final int currentLevel;
  final int minDays;
  final int daysElapsed;
  final List<LevelConfig> allLevels;
  final List<LevelHistory> history;

  LevelOverviewData({
    required this.currentLevel,
    required this.minDays,
    required this.daysElapsed,
    required this.allLevels,
    required this.history,
  });

  double get progressPercent => (daysElapsed / minDays * 100).clamp(0, 100);
}
```

## State Management (Zustand + TanStack Query)

```typescript
final levelOverviewProvider = useQuery hook.autoDispose.family<LevelOverviewData, String>((ref, roomId) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/rooms/$roomId/level-overview'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load level overview');
  return LevelOverviewData.fromJson(jsonDecode(response.body)['data']);
});
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load | Fetch level data | Skeleton |
| Loaded | Data received | Display all info | All cards visible |
| Error | API failure | Show error message | Error card + Retry |

## Actions & Events Table

| Action | Trigger | Handler | Next Screen |
|--------|---------|---------|-------------|
| Back | Tap button | Next.js App Router.pop() | SCR-18 |

## API Endpoints Table

| Method | Endpoint | Request | Response 200 |
|--------|----------|---------|--------------|
| GET | /api/v1/rooms/{room_id}/level-overview | - | {data: overview_obj} |

## Database Tables

| Table | Schema | Fields |
|-------|--------|--------|
| friend_rooms | dating_zone | current_level, level_min_days |
| level_config | dating_zone | level, min_days, features_json |
| level_history | dating_zone | from_level, to_level, progressed_at |

## Business Rules

1. Progress bar tính toán: (days_elapsed / min_days) * 100
2. Features unlocked hiển thị từ level 1 đến current level
3. Features của level > current hiển thị với ○ (locked icon)
4. History sắp xếp theo progressed_at DESC
5. Min days là độ dài level hiện tại, từ level_config.min_days của current_level

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| API Error | "Không thể tải thông tin cấp độ" |
| Timeout | "Timed out. Thử lại?" |

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/chat/level_overview/page.tsx`

**Packages:** @tanstack/react-query, ky

**Route:** `'/chat/:room_id/level-overview'`

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).