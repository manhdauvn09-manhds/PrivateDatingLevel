# SCR-27: Mutual Reveal

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-27 |
| Group | G: Level 5 |
| Module | level_5 |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | identity-svc (gRPC), room-svc |
| Navigation From | SCR-26 (Mutual Reveal option) |
| Navigation To | SCR-26 (back), SCR-18 (after reveal) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Reveal Identity?        │
├─────────────────────────┤
│ Share your real name    │
│ only if partner also    │
│ agrees.                 │
│                         │
│ [Agree] [Decline]       │
└─────────────────────────┘
```

## Component Tree

```
SCR-27Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (Dart)

```dart
class SCR27Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR27Data({
    required this.id,
    required this.metadata,
  });

  factory SCR27Data.fromJson(Map<String, dynamic> json) =>
    SCR27Data(
      id: json['id'],
      metadata: json,
    );
}
```

## Riverpod Providers

```dart
final scr27Provider = FutureProvider.autoDispose<SCR27Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR27Data.fromJson(jsonDecode(response.body)['data']);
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

1. Consent screen, explain what reveals
2. POST /api/v1/rooms/{room_id}/reveal
3. Mutual agree → identity-svc (gRPC internal call)
4. One-sided → waiting state
5. Decline → no reveal
6. Can revoke consent (optional)

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Flutter Implementation Notes

**File Path:** `lib/screens/scr_27_screen.dart`

**Packages:** riverpod, http, go_router

**Route:** `'/scr_27'`

---
