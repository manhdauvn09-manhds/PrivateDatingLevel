# SCR-01: App Splash / Loading

## Meta
| Key | Value |
|-----|-------|
| **Screen ID** | SCR-01 |
| **Group** | Module A: Onboarding |
| **Module** | Module A: Onboarding & Auth |
| **Platform** | Web (Responsive, PWA-ready) |
| **Auth Required** | No (but checks existing) |
| **Service** | auth-svc |
| **Nav From** | App Start |
| **Nav To** | SCR-02, SCR-03, SCR-05, SCR-11, SCR-06 |

## Architecture Context
- **API Gateway**: HTTPS / WSS
- **Backend Service**: Auth Service (Go/Gin), Room Service (Go/Fiber), Profile Service (Go/Fiber)
- **Cache Layer**: Redis (sessions, rate limit, suggestions cache, online status)
- **Security**: PII regex+ML filter, AES-256-GCM encryption, HMAC-SHA256, PKCE

## Wireframe
```

┌─────────────────────────┐
│                         │
│                         │
│     PrivateLevelUp      │ (Logo + gradient)
│        Dating           │
│                         │
│  ◆ ◆ ◆ (Loading)       │
│                         │
│ Checking credentials... │
│                         │
└─────────────────────────┘
  
```

## Component Tree
```

SplashScreen
├── Container (gradient background)
│   ├── Logo (SVG/Image, 120x120, framer-motion AnimatePresence)
│   ├── AppName (Text, bold, 24sp)
│   ├── LoadingIndicator (Spinner (lucide Loader2))
│   └── StatusText (Text, 14sp, opacity 0.7)
└── Timer (1.5s minimum before nav)
  
```

## Data Models (TypeScript)
```typescript

class SessionCheckResponse {
  final bool isAuthenticated;
  final String? userId;
  final String? userStatus; // active, pending, deactivated
  final String? nextScreen; // SCR-02, SCR-03, etc
  final DateTime? tokenExpiresAt;

  SessionCheckResponse({
    required this.isAuthenticated,
    this.userId,
    this.userStatus,
    this.nextScreen,
    this.tokenExpiresAt,
  });

  factory SessionCheckResponse.fromJson(Map<String, dynamic> json) {
    return SessionCheckResponse(
      isAuthenticated: json['is_authenticated'] ?? false,
      userId: json['user_id'],
      userStatus: json['user_status'],
      nextScreen: json['next_screen'],
      tokenExpiresAt: json['token_expires_at'] != null
        ? DateTime.parse(json['token_expires_at'])
        : null,
    );
  }
}
  
```

## State Management (Zustand + TanStack Query)
```typescript

final sessionCheckProvider = useQuery hook<SessionCheckResponse>((ref) async {
  final authService = queryClient.getQueryData / useStore(authServiceProvider);
  return authService.checkSession();
});

final splashNavigationProvider = useQuery hook<String>((ref) async {
  final session = await queryClient.getQueryData / useStore(sessionCheckProvider.future);

  // Minimum 1.5s display
  await Future.delayed(Duration(milliseconds: 1500));

  if (!session.isAuthenticated) return '/onboarding';

  switch (session.userStatus) {
    case 'pending': return '/verification-status';
    case 'active': return '/home';
    case 'deactivated': return '/account-deactivated';
    default: return '/sign-in';
  }
});
  
```

## States

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Initializing | App launched | Fetch auth token from httpOnly cookie, verify JWT | Logo fades in, loading spinner starts |
| Checking Session | Token exists | POST /api/v1/auth/session, check expiry | Spinner spins, status text updates |
| Routing | Check complete | Determine next screen based on user status | FadeOut transition to next screen |
| TokenExpired | Token > 7 days old | Refresh token or logout | Navigate to sign-in |
  

## Actions & Events

| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|----------------|
| Check Auth | App launch | Validate JWT in httpOnly cookie | GET /api/v1/auth/session | SCR-02/03/05/11/06 | Timeout: retry 3x, then SCR-03 |
| Timer Start | UI ready | Set 1.5s minimum display | - | - | - |
| Route Decision | Check complete + timer | Navigate based on status | - | Dynamic | - |
  

## API Endpoints

| Method | Endpoint | Service | Request Body | Response (200) | Error Codes |
|--------|----------|---------|-------------|----------------|-------------|
| GET | /api/v1/auth/session | auth-svc | Empty | SessionCheckResponse | 401, 502 |
  

## API Request/Response Examples
```json

// GET /api/v1/auth/session
// Headers: Authorization: Bearer {jwt_token}
// Response 200:
{
  "is_authenticated": true,
  "user_id": "usr_abc123def456",
  "user_status": "active",
  "next_screen": "home",
  "token_expires_at": "2026-05-13T10:30:00Z"
}

// Response 401:
{
  "error": "invalid_token",
  "message": "Token expired or invalid"
}
  
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| identity_records | identity_zone | next_verification_due_at, verified_at | Check if re-verification needed |
| users | dating_zone | id, status, user_id, active | Check user account status |
  

## DB Query Patterns
```sql

-- Check identity verification status
SELECT id, verified_at, next_verification_due_at FROM identity_zone.identity_records
WHERE user_id = ? AND verified_at IS NOT NULL;

-- Check user account status
SELECT id, status, deactivated_at FROM dating_zone.users
WHERE user_id = ? LIMIT 1;
  
```

## Business Rules

1. Luôn hiển thị splash tối thiểu 1.5 giây để tạo trải nghiệm chuyên nghiệp
2. Không bao giờ hiển thị PII trên màn hình splash
3. Token phải được kiểm tra hạn sử dụng (expiry) trước khi định tuyến
4. Nếu token đã hết hạn >7 ngày, yêu cầu đăng nhập lại
5. Hạn chế thời gian timeout kiểm tra phiên là 5 giây, nếu không respond thì điều hướng đến SCR-03
6. Mã JWT phải lưu an toàn trong httpOnly cookie (Keychain/Keystore)
  

## Error Handling

| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|-------------------|--------|
| Token Expired | 401 | "Vui lòng đăng nhập lại" | Navigate to SCR-03 |
| Network Timeout | - | "Không thể kết nối. Thử lại?" | Retry 3 times, then SCR-03 |
| Invalid Session | 401 | "Phiên hết hiệu lực" | Clear httpOnly cookie, go to SCR-03 |
| Server Error | 502/503 | "Lỗi máy chủ. Vui lòng thử lại" | Retry after 2s delay |
  

## Navigation Guards
```typescript

// Route guard in Next.js App Router config
Route segment (file-based)(
  path: '/splash',
  builder: (context, state) => const SplashScreen(),
  redirect: (context, state) async {
    final prefs = localStorage.getInstance();
    final hasToken = await prefs.then((p) => p.getString('jwt_token') != null);
    if (hasToken && !state.fullPath?.contains('splash') ?? true) {
      return '/home';
    }
    return null;
  },
),
  
```

## Web Implementation Notes (Next.js 14)

- **File**: src/app/splash/splash/page.tsx
- **Widgets**: framer-motion AnimatePresence, Spinner (lucide Loader2), GradientContainer
- **State**: sessionCheckProvider, splashNavigationProvider
- **Packages**: @tanstack/react-query + zustand, Next.js App Router, next/headers cookies()
- **Route**: Next.js App Router path: '/splash', redirect logic
- **Animation**: framer-motion AnimatePresence (duration: 300ms), then fade out on exit (duration: 400ms)
- **httpOnly cookie**: Use next/headers cookies() plugin for JWT token

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).