# SCR-31: Dissolved Partnership

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-31 |
| Group | G: Level 5 |
| Module | level_5 |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | room-svc, profile-svc |
| Navigation From | SCR-30 (Dissolve button) |
| Navigation To | SCR-11 (home) |

## Architecture Context

```
Client → room-svc / profile-svc / identity-svc
```

## Wireframe

```
┌─────────────────────────┐
│ Partnership Ended       │
├─────────────────────────┤
│ Dissolved: 2026-04-13   │
│                         │
│ You can now date again. │
│                         │
│ [Return to Dating]      │
└─────────────────────────┘
```

## Component Tree

```
SCR-31Screen
├── AppBar
├── Column
│   └── [Content Widgets]
└── Button/Actions
```

## Data Models (Dart)

```dart
class SCR31Data {
  final String id;
  final Map<String, dynamic> metadata;

  SCR31Data({
    required this.id,
    required this.metadata,
  });

  factory SCR31Data.fromJson(Map<String, dynamic> json) =>
    SCR31Data(
      id: json['id'],
      metadata: json,
    );
}
```

## Riverpod Providers

```dart
final scr31Provider = FutureProvider.autoDispose<SCR31Data>((ref) async {
  final token = ref.read(authServiceProvider).getToken();
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/data'),
    headers: {'Authorization': 'Bearer $token'},
  );

  if (response.statusCode != 200) throw Exception('Failed to load');
  return SCR31Data.fromJson(jsonDecode(response.body)['data']);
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

1. Dissolution confirmation
2. Date shown
3. Optional cooldown period
4. Return to home (discovery enabled)

## Error Handling

| Error | User Message (VI) |
|-------|---------|
| Generic Error | "Có lỗi xảy ra. Thử lại?" |

## Flutter Implementation Notes

**File Path:** `lib/screens/scr_31_screen.dart`

**Packages:** riverpod, http, go_router

**Route:** `'/scr_31'`

---
