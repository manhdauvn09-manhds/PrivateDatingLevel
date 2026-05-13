# SCR-25: Anonymous Feedback

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-25 |
| Group | F: Level System |
| Module | level_system |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | SCR-24 (Room Closed) |
| Navigation To | SCR-11 (skip/submit) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Rate Experience         │
├─────────────────────────┤
│ ⭐⭐⭐⭐⭐ (4 stars)       │
│                         │
│ [Feedback text field]   │
│                         │
│ [Skip] [Submit]         │
└─────────────────────────┘
```

## Component Tree

```
SCR-25Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (TypeScript)

```typescript
class SCR25Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR25Data({
    required this.id,
    required this.metadata,
  });

  factory SCR25Data.fromJson(Map<String, dynamic> json) =>
    SCR25Data(
      id: json['id'],
      metadata: json,
    );
}
```

## State Management (Zustand + TanStack Query)

```typescript
final scr25Provider = useQuery hook.autoDispose<SCR25Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR25Data.fromJson(jsonDecode(response.body)['data']);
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

1. Star rating 1-5
2. Optional text feedback (PII filtered)
3. Anonymous: no user identifier linked
4. Skip navigates SCR-11
5. Submit navigates SCR-11

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/scr_25/page.tsx`

**Packages:** @tanstack/react-query, ky (HTTP), Next.js App Router

**Route:** `'/scr_25'`

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).