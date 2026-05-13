# SCR-23: Level Up Celebration

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-23 |
| Group | F: Level System |
| Module | level_system |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | WebSocket event (after mutual vote up) |
| Navigation To | SCR-18 (continue) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ 🎉 Congratulations! 🎉 │
├─────────────────────────┤
│ You reached Level 3!    │
│                         │
│ New Features:           │
│ ✓ Voice Call            │
│ ✓ Stickers              │
├─────────────────────────┤
│ [Continue to Chat]      │
└─────────────────────────┘
```

## Component Tree

```
SCR-23Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (TypeScript)

```typescript
class SCR23Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR23Data({
    required this.id,
    required this.metadata,
  });

  factory SCR23Data.fromJson(Map<String, dynamic> json) =>
    SCR23Data(
      id: json['id'],
      metadata: json,
    );
}
```

## State Management (Zustand + TanStack Query)

```typescript
final scr23Provider = useQuery hook.autoDispose<SCR23Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR23Data.fromJson(jsonDecode(response.body)['data']);
});
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load | Fetch data | Skeleton |
| Loaded | Data received | Display content | Show all UI |
| Error | API failure | Show error | Error message |

## Actions & Events Table

| Action | Trigger | Handler | API Call | Next Screen |
|--------|---------|---------|----------|-------------|
| Back | Tap back | Next.js App Router.pop() | - | Previous |
| Submit | Tap button | Send request | POST | Next |

## API Endpoints Table

| Method | Endpoint | Request | Response 200 |
|--------|----------|---------|---|
| GET/POST | /api/v1/resource | {data} | {status: "ok"} |

## Database Tables

| Table | Schema | Fields |
|-------|--------|--------|
| resource_table | dating_zone | field1, field2 |

## Business Rules

1. Hiển thị confetti animation
2. Hiển thị newly unlocked features từ level_config
3. Continue button quay lại SCR-18
4. Triggered bởi WebSocket level_up event

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/scr_23/page.tsx`

**Packages:** @tanstack/react-query, ky (HTTP), Next.js App Router

**Route:** `'/scr_23'`

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).