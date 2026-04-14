# SCR-29: Commit Confirmation

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-29 |
| Group | G: Level 5 |
| Module | level_5 |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | SCR-26 (Commit option) |
| Navigation To | SCR-26 (back), SCR-30 (mutual confirm) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Commit to Partnership?  │
├─────────────────────────┤
│ Become official         │
│ partners. Both must     │
│ agree.                  │
│                         │
│ [Confirm] [Cancel]      │
└─────────────────────────┘
```

## Component Tree

```
SCR-29Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (Dart)

```dart
class SCR29Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR29Data({
    required this.id,
    required this.metadata,
  });

  factory SCR29Data.fromJson(Map<String, dynamic> json) =>
    SCR29Data(
      id: json['id'],
      metadata: json,
    );
}
```

## Riverpod Providers

```dart
final scr29Provider = FutureProvider.autoDispose<SCR29Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR29Data.fromJson(jsonDecode(response.body)['data']);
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

1. Explain partnership commitment
2. Mutual confirm → create partnership
3. One-sided → waiting state
4. Only 1 active partnership per user
5. Dissolve option later

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Flutter Implementation Notes

**File Path:** `lib/screens/scr_29_screen.dart`

**Packages:** riverpod, http, go_router

**Route:** `'/scr_29'`

---
