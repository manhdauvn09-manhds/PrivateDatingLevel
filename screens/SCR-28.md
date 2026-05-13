# SCR-28: Schedule Date

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-28 |
| Group | G: Level 5 |
| Module | level_5 |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | SCR-26 (Schedule Date option) |
| Navigation To | SCR-26 (back), SCR-18 (after proposal) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Plan a Date             │
├─────────────────────────┤
│ Date: [2026-04-20]      │
│ Time: [14:00]           │
│ Location: [Coffee shop] │
│                         │
│ [Send Proposal]         │
└─────────────────────────┘
```

## Component Tree

```
SCR-28Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (TypeScript)

```typescript
class SCR28Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR28Data({
    required this.id,
    required this.metadata,
  });

  factory SCR28Data.fromJson(Map<String, dynamic> json) =>
    SCR28Data(
      id: json['id'],
      metadata: json,
    );
}
```

## State Management (Zustand + TanStack Query)

```typescript
final scr28Provider = useQuery hook.autoDispose<SCR28Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR28Data.fromJson(jsonDecode(response.body)['data']);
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

1. Date picker, time picker
2. Location text input
3. POST creates date_proposals
4. Partner receives notification
5. Partner can accept/decline

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/scr_28/page.tsx`

**Packages:** @tanstack/react-query, ky (HTTP), Next.js App Router

**Route:** `'/scr_28'`

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).