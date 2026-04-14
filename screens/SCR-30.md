# SCR-30: Partnered Status

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-30 |
| Group | G: Level 5 |
| Module | level_5 |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | SCR-29 (after mutual commit) |
| Navigation To | SCR-26, SCR-31 (dissolve) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Partnered with John     │
├─────────────────────────┤
│ Since: 2026-04-13       │
│                         │
│ [View Profile]          │
│ [Message]               │
│                         │
│ [Dissolve Partnership]  │
└─────────────────────────┘
```

## Component Tree

```
SCR-30Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (Dart)

```dart
class SCR30Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR30Data({
    required this.id,
    required this.metadata,
  });

  factory SCR30Data.fromJson(Map<String, dynamic> json) =>
    SCR30Data(
      id: json['id'],
      metadata: json,
    );
}
```

## Riverpod Providers

```dart
final scr30Provider = FutureProvider.autoDispose<SCR30Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR30Data.fromJson(jsonDecode(response.body)['data']);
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
| Back | Tap back | GoRouter.pop() | - | Previous |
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

1. Display partnership info
2. Dissolve button → confirm → SCR-31
3. Has partner flag in users
4. Only 1 active partnership

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Flutter Implementation Notes

**File Path:** `lib/screens/scr_30_screen.dart`

**Packages:** riverpod, http, go_router

**Route:** `'/scr_30'`

---
