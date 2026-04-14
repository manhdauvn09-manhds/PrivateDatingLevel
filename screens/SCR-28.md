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

## Data Models (Dart)

```dart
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

## Riverpod Providers

```dart
final scr28Provider = FutureProvider.autoDispose<SCR28Data>((ref) async {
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

1. Date picker, time picker
2. Location text input
3. POST creates date_proposals
4. Partner receives notification
5. Partner can accept/decline

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Flutter Implementation Notes

**File Path:** `lib/screens/scr_28_screen.dart`

**Packages:** riverpod, http, go_router

**Route:** `'/scr_28'`

---
