# SCR-24: Room Closed

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-24 |
| Group | F: Level System |
| Module | level_system |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | SCR-22 (any vote=end or no mutual up) |
| Navigation To | SCR-25 (feedback), SCR-11 (home) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Friendship Ended        │
├─────────────────────────┤
│ This room has closed.   │
│                         │
│ Reason: No mutual       │
│ agreement to continue   │
├─────────────────────────┤
│ [Feedback] [Home]       │
└─────────────────────────┘
```

## Component Tree

```
SCR-24Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (Dart)

```dart
class SCR24Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR24Data({
    required this.id,
    required this.metadata,
  });

  factory SCR24Data.fromJson(Map<String, dynamic> json) =>
    SCR24Data(
      id: json['id'],
      metadata: json,
    );
}
```

## Riverpod Providers

```dart
final scr24Provider = FutureProvider.autoDispose<SCR24Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR24Data.fromJson(jsonDecode(response.body)['data']);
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

1. Hiển thị generic reason, không reveal vote của partner
2. Feedback CTA navigate SCR-25
3. Home button navigate SCR-11

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Flutter Implementation Notes

**File Path:** `lib/screens/scr_24_screen.dart`

**Packages:** riverpod, http, go_router

**Route:** `'/scr_24'`

---
