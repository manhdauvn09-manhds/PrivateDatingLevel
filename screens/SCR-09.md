# SCR-09: Profile Step3: Preferences

## Meta
| Key | Value |
|-----|-------|
| **Screen ID** | SCR-09 |
| **Group** | Module B: Profile Setup |
| **Module** | Module (Onboarding/Profile/Discovery/Friends) |
| **Platform** | Mobile / Web |
| **Auth Required** | Yes |
| **Service** | profile-svc |
| **Nav From** | Variable |
| **Nav To** | Variable |

## Architecture Context
- **API Gateway**: HTTPS / WSS
- **Backend Service**: Auth Service (Go/Gin), Room Service (Go/Fiber), Profile Service (Go/Fiber)
- **Cache Layer**: Redis (sessions, rate limit, suggestions cache, online status)
- **Security**: PII regex+ML filter, AES-256-GCM encryption, HMAC-SHA256, PKCE

## Wireframe
```

┌──────────────────────────┐
│  Profile Step3: Preferences          │
│                          │
│  [UI Wireframe]          │
│                          │
│  [Components layout]     │
│                          │
└──────────────────────────┘
    
```

## Component Tree
```

SCR-09Screen
├── SafeArea
├── Column
│   ├── Header/AppBar
│   ├── MainContent
│   │   └── Various widgets
│   └── BottomSection
└── Navigation/Controls
    
```

## Data Models (Dart)
```dart

class SCR09Data {
  final String id;
  final String name;

  SCR09Data({
    required this.id,
    required this.name,
  });

  factory SCR09Data.fromJson(Map<String, dynamic> json) {
    return SCR09Data(
      id: json['id'],
      name: json['name'],
    );
  }
}
    
```

## Riverpod Providers
```dart

final scr09Provider = FutureProvider((ref) async {
  // Fetch data from API
  return null;
});
    
```

## States

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load | Fetch data | Loading spinner |
| Loaded | Data fetched | Display content | Content visible |
| Error | API error | Show error message | Error message shown |
    

## Actions & Events

| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|----------------|
| Load Data | Screen enter | Fetch from API | GET /api/v1/... | - | Show error |
    

## API Endpoints

| Method | Endpoint | Service | Request Body | Response (200) | Error Codes |
|--------|----------|---------|-------------|----------------|-------------|
| GET | /api/v1/... | profile-svc | - | Data object | 401, 502 |
    

## API Request/Response Examples
```json

// GET /api/v1/...
// Response 200:
{
  "id": "...",
  "name": "...",
  "data": {}
}
    
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| ... | dating_zone | fields | Description |
    

## DB Query Patterns
```sql

-- Main query for this screen
SELECT * FROM dating_zone.table WHERE condition = ?;
    
```

## Business Rules

1. Rule 1 in Vietnamese
2. Rule 2 in Vietnamese
3. Rule 3 in Vietnamese
    

## Error Handling

| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|-------------------|--------|
| Error | 502 | "Lỗi. Vui lòng thử lại" | Retry |
    

## Navigation Guards
```dart

// Navigation guard
GoRoute(
  path: '/scr-09',
  builder: (context, state) => SCR-09Screen(),
),
    
```

## Flutter Implementation Notes

- **File**: lib/screens/.../scr-09_screen.dart
- **Widgets**: Various
- **State**: scr-09Provider
- **Packages**: flutter_riverpod, http
- **Route**: GoRouter path
- **Animation**: Fade transitions
    
