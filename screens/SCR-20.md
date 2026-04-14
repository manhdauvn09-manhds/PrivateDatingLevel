# SCR-20: Icebreaker

## Meta Information

| Field | Value |
|-------|-------|
| Screen ID | SCR-20 |
| Group | E: Chat |
| Module | chat |
| Platform | Mobile (iOS/Android) |
| Auth Required | JWT RS256 |
| Backend Service | chat-svc, room-svc |
| Navigation From | SCR-18 (Chat) |
| Navigation To | SCR-18 (skip/share) |

## Architecture Context

```
Client → chat-svc → icebreaker_prompts (hardcoded or DB)
```

## Wireframe

```
┌─────────────────────────┐
│ Let's Get Started! 🎉  │
├─────────────────────────┤
│                         │
│ "What's your favorite   │
│  travel destination?"   │
│                         │
├─────────────────────────┤
│ [Share to Chat] [Skip]  │
└─────────────────────────┘
```

## Component Tree

```
IcebreakerScreen
├── Column
│   ├── Text("Let's Get Started! 🎉")
│   ├── Card
│   │   └── Text(prompt, style: large)
│   └── Row([ShareButton, SkipButton])
```

## Data Models (Dart)

```dart
class Icebreaker {
  final String id;
  final String prompt;
  final String? category;

  Icebreaker({
    required this.id,
    required this.prompt,
    this.category,
  });
}
```

## Riverpod Providers

```dart
final icebreakerProvider = FutureProvider.autoDispose<Icebreaker>((ref) async {
  final response = await http.get(
    Uri.parse('${ApiConfig.baseUrl}/api/v1/icebreakers/random'),
  );

  if (response.statusCode != 200) throw Exception('Failed to load icebreaker');
  return Icebreaker.fromJson(jsonDecode(response.body)['data']);
});
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial | Fetch prompt | Skeleton |
| Loaded | Prompt received | Display | Show prompt & buttons |

## Actions & Events Table

| Action | Trigger | Handler | Next Screen |
|--------|---------|---------|-------------|
| Share | Tap button | Send as system message | SCR-18 |
| Skip | Tap button | Dismiss | SCR-18 |

## API Endpoints Table

| Method | Endpoint | Response 200 |
|--------|----------|---|
| GET | /api/v1/icebreakers/random | {data: icebreaker_obj} |

## Business Rules

1. Hiển thị random icebreaker từ danh sách
2. Share gửi như system message đến partner
3. Skip quay lại chat

## Flutter Implementation Notes

**File Path:** `lib/screens/chat/icebreaker_screen.dart`

**Route:** `'/chat/:room_id/icebreaker'`

---
