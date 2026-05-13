# SCR-26: Level 5 Options

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-26 |
| Group | G: Level 5 |
| Module | level_5 |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc |
| Navigation From | SCR-18 (Level 5 button) |
| Navigation To | SCR-27, SCR-28, SCR-29, or SCR-18 (back) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Level 5 Options         │
├─────────────────────────┤
│ [Mutual Reveal]         │
│ Exchange real names     │
│                         │
│ [Schedule Date]         │
│ Plan a meeting          │
│                         │
│ [Commit]                │
│ Become partners         │
├─────────────────────────┤
│ [Back]                  │
└─────────────────────────┘
```

## Component Tree

```
SCR-26Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (TypeScript)

```typescript
class SCR26Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR26Data({
    required this.id,
    required this.metadata,
  });

  factory SCR26Data.fromJson(Map<String, dynamic> json) =>
    SCR26Data(
      id: json['id'],
      metadata: json,
    );
}
```

## State Management (Zustand + TanStack Query)

```typescript
final scr26Provider = useQuery hook.autoDispose<SCR26Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR26Data.fromJson(jsonDecode(response.body)['data']);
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

1. Chỉ hiển thị nếu level = 5
2. Mỗi option yêu cầu two-way consent
3. Waiting state nếu partner chưa agree
4. Back button quay lại SCR-18

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Web Implementation Notes (Next.js 14)

**File Path:** `src/app/scr_26/page.tsx`

**Packages:** @tanstack/react-query, ky (HTTP), Next.js App Router

**Route:** `'/scr_26'`

---

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).