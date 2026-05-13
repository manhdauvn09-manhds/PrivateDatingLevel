# SCR-03: SSO Sign-In

## Meta
| Key | Value |
|-----|-------|
| **Screen ID** | SCR-03 |
| **Group** | Module A: Onboarding |
| **Module** | Module A: Onboarding & Auth |
| **Platform** | Web (Responsive, PWA-ready) |
| **Auth Required** | No |
| **Service** | auth-svc, identity-svc |
| **Nav From** | SCR-01, SCR-02 |
| **Nav To** | SCR-07, SCR-11, SCR-04, SCR-06 |

## Architecture Context
- **API Gateway**: HTTPS / WSS
- **Backend Service**: Auth Service (Go/Gin), Identity Service (Go/Fiber)
- **Cache Layer**: Redis (PKCE verifier storage, rate limits)
- **Security**: OIDC/PKCE flow, AES-256-GCM token storage, JWT RS256

## Wireframe
```
┌─────────────────────────────┐
│                             │
│   PrivateLevelUp Dating     │
│   Verified Community        │
│                             │
│                             │
│  ┌──────────────────────┐   │
│  │ [🔐 Sign in with SSO]│   │
│  └──────────────────────┘   │
│                             │
│  Or sign in with:           │
│  [Google] [Apple] [Mobile]  │
│                             │
│  ─────────────────────────  │
│                             │
│  Privacy Policy | Terms     │
│                             │
└─────────────────────────────┘
```

## Component Tree
```
SignInScreen
├── div with safe-area-inset padding
├── SingleChildScrollView
│   └── Column
│       ├── Logo & Branding
│       │   ├── Image (logo, 80x80)
│       │   └── Text (app name + tagline)
│       ├── MainButtonSection
│       │   └── ElevatedButton
│       │       ├── Icon (lock icon)
│       │       ├── Text ("Sign in with Company SSO")
│       │       └── onPressed: initiateOIDC()
│       ├── DividerSection
│       │   ├── Text ("Or sign in with:")
│       │   └── SizedBox
│       ├── SocialButtonsRow
│       │   ├── SocialButton (Google)
│       │   ├── SocialButton (Apple)
│       │   └── SocialButton (Mobile)
│       └── BottomLinksSection
│           ├── TextButton (Privacy Policy)
│           └── TextButton (Terms of Service)
└── LoadingOverlay (during auth flow)
```

## Data Models (TypeScript)
```typescript
class AuthCallbackRequest {
  final String authCode;
  final String codeVerifier;
  final String? redirectUri;

  AuthCallbackRequest({
    required this.authCode,
    required this.codeVerifier,
    this.redirectUri,
  });

  Map<String, dynamic> toJson() => {
    'auth_code': authCode,
    'code_verifier': codeVerifier,
    'redirect_uri': redirectUri,
  };
}

class AuthCallbackResponse {
  final String accessToken;
  final String refreshToken;
  final DateTime expiresAt;
  final String userId;
  final String userStatus; // new, verified, pending, deactivated
  final String? nextScreen;

  AuthCallbackResponse({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresAt,
    required this.userId,
    required this.userStatus,
    this.nextScreen,
  });

  factory AuthCallbackResponse.fromJson(Map<String, dynamic> json) {
    return AuthCallbackResponse(
      accessToken: json['access_token'],
      refreshToken: json['refresh_token'],
      expiresAt: DateTime.parse(json['expires_at']),
      userId: json['user_id'],
      userStatus: json['user_status'],
      nextScreen: json['next_screen'],
    );
  }
}
```

## State Management (Zustand + TanStack Query)
```typescript
final signInProvider = useQuery hook<void>((ref) async {
  // Placeholder provider for sign-in logic
});

final authServiceProvider = Provider<AuthService>((ref) {
  return AuthService(ref);
});

class AuthService {
  final Ref ref;
  static const String _clientId = 'private-levelup-dating-app';
  static const String _redirectUri = 'https://app.privatelevelup.dating/auth/callback';

  AuthService(this.ref);

  Future<String> generatePKCEChallenge() async {
    final random = Random.secure();
    final values = List<int>.generate(32, (i) => random.nextInt(256));
    final codeVerifier = base64Url.encode(values)
        .replaceAll('=', '')
        .replaceAll('+', '-')
        .replaceAll('/', '_');
    return codeVerifier;
  }

  Future<String> generateCodeChallenge(String codeVerifier) async {
    final bytes = utf8.encode(codeVerifier);
    final digest = sha256.convert(bytes);
    return base64Url.encode(digest.bytes)
        .replaceAll('=', '')
        .replaceAll('+', '-')
        .replaceAll('/', '_');
  }

  Future<void> initiateOIDCFlow() async {
    final codeVerifier = await generatePKCEChallenge();
    final codeChallenge = await generateCodeChallenge(codeVerifier);
    await _saveCodeVerifier(codeVerifier);

    final oidcUri = 'https://sso.company.com/oauth/authorize?'
        'client_id=$_clientId'
        '&redirect_uri=$_redirectUri'
        '&response_type=code'
        '&scope=openid profile email'
        '&code_challenge=$codeChallenge'
        '&code_challenge_method=S256';

    if (await canLaunchUrl(Uri.parse(oidcUri))) {
      await launchUrl(Uri.parse(oidcUri));
    }
  }

  Future<AuthCallbackResponse> handleAuthCallback(String authCode) async {
    final codeVerifier = await _getCodeVerifier();

    final response = await http.post(
      Uri.parse('https://api.privatelevelup.dating/api/v1/auth/callback'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'auth_code': authCode,
        'code_verifier': codeVerifier,
        'redirect_uri': _redirectUri,
      }),
    );

    if (response.statusCode == 200) {
      final data = AuthCallbackResponse.fromJson(jsonDecode(response.body));
      final secureStorage = cookies() // Next.js next/headers;
      await secureStorage.write(key: 'access_token', value: data.accessToken);
      await secureStorage.write(key: 'refresh_token', value: data.refreshToken);
      return data;
    } else {
      throw Exception('Auth callback failed: ${response.statusCode}');
    }
  }

  Future<void> _saveCodeVerifier(String verifier) async {
    final secureStorage = cookies() // Next.js next/headers;
    await secureStorage.write(key: 'pkce_code_verifier', value: verifier);
  }

  Future<String> _getCodeVerifier() async {
    final secureStorage = cookies() // Next.js next/headers;
    return await secureStorage.read(key: 'pkce_code_verifier') ?? '';
  }
}
```

## States
| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Idle | Initial load | Display sign-in options | All buttons enabled |
| Initiating OIDC | User taps SSO button | Generate PKCE, launch browser | Button disabled, loading spinner |
| Waiting for Callback | Browser open | Listen for deep link callback | LoadingOverlay visible |
| Processing Auth | Auth code received | POST /api/v1/auth/callback | Loading, tokens stored |
| New User | Status = "new" | Save user ID, navigate to SCR-07 | Transition animation |
| Verified User | Status = "verified" | Navigate to SCR-11 | Transition animation |
| Pending Verification | Status = "pending" | Navigate to SCR-04 | Transition animation |
| Deactivated User | Status = "deactivated" | Navigate to SCR-06 | Transition animation |

## Actions & Events
| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|----------------|
| Start OIDC | Tap SSO button | initiateOIDCFlow() | - | (Browser) | Show error alert |
| Receive Code | Browser redirect | handleAuthCallback() | POST /api/v1/auth/callback | SCR-07/11/04/06 | Retry 3x, show error |
| Store Tokens | Auth success | Save JWT + refresh to httpOnly cookie | - | - | Fail loudly |
| Handle Error | Auth fails | Show error message | - | SCR-03 (retry) | Alert with retry option |

## API Endpoints
| Method | Endpoint | Service | Request Body | Response (200) | Error Codes |
|--------|----------|---------|-------------|----------------|-------------|
| POST | /api/v1/auth/callback | auth-svc | AuthCallbackRequest | AuthCallbackResponse | 400, 401, 502 |

## API Request/Response Examples
```json
// POST /api/v1/auth/callback
{
  "auth_code": "oidc_authcode_xyz123",
  "code_verifier": "generated_pkce_verifier_abc123",
  "redirect_uri": "https://app.privatelevelup.dating/auth/callback"
}

// Response 200:
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "refresh_token_xyz",
  "expires_at": "2026-04-14T10:30:00Z",
  "user_id": "usr_abc123def456",
  "user_status": "verified",
  "next_screen": "/home"
}

// Response 400 (Invalid Code):
{
  "error": "invalid_auth_code",
  "message": "Authorization code is invalid or expired"
}

// Response 401 (Unauthorized):
{
  "error": "unauthorized",
  "message": "User not authorized for this app"
}
```

## Database Tables
| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| identity_records | identity_zone | user_id, verified_at, next_verification_due_at | Check identity verification |
| users | dating_zone | user_id, status, created_at, updated_at | Check user account status |

## DB Query Patterns
```sql
-- Create or update user account on first login (identity-svc)
INSERT INTO dating_zone.users (user_id, status, created_at)
VALUES (?, 'new', NOW())
ON DUPLICATE KEY UPDATE updated_at = NOW();

-- Check user verification status
SELECT status, verified_at FROM dating_zone.users WHERE user_id = ? LIMIT 1;
```

## Business Rules
1. OIDC/PKCE là phương thức xác thực duy nhất, không cho phép đăng nhập thủ công
2. JWT token phải lưu trữ an toàn trong httpOnly cookie
3. Nếu người dùng là "new", điều hướng đến SCR-07
4. Nếu người dùng là "verified", điều hướng đến SCR-11
5. Nếu người dùng là "pending", điều hướng đến SCR-04
6. Nếu người dùng là "deactivated", điều hướng đến SCR-06
7. Token có thời gian hết hạn, lưu expires_at để kiểm tra
8. Refresh token phải được lưu để làm mới JWT khi hết hạn
9. Không được bao giờ hiển thị auth code hay code_verifier trên UI

## Error Handling
| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|-------------------|--------|
| Invalid Auth Code | 400 | "Mã xác thực không hợp lệ. Vui lòng thử lại" | Show error, allow retry |
| Unauthorized | 401 | "Bạn không được phép truy cập ứng dụng này" | Show error, go to SCR-03 |
| OIDC Initiation Failed | - | "Không thể kết nối SSO. Vui lòng thử lại" | Show error, allow retry |
| Network Timeout | - | "Mất kết nối. Thử lại?" | Retry 3 times with exponential backoff |
| httpOnly cookie Fail | - | "Lỗi lưu trữ token. Vui lòng liên hệ hỗ trợ" | Show error, contact support |

## Navigation Guards
```typescript
// Deep link handler for OAuth callback
Route segment (file-based)(
  path: '/auth/callback',
  builder: (context, state) {
    final code = state.uri.queryParameters['code'];
    final error = state.uri.queryParameters['error'];

    if (error != null) {
      return SignInErrorScreen(error: error);
    }

    if (code != null) {
      return AuthCallbackScreen(authCode: code);
    }

    return const SignInScreen();
  },
),
```

## Web Implementation Notes (Next.js 14)
- **File**: src/app/auth/sign_in/page.tsx
- **Widgets**: ElevatedButton, Column, SingleChildScrollView, LoadingOverlay
- **State**: authServiceProvider, signInProvider
- **Packages**: @tanstack/react-query + zustand, http, url_launcher, next/headers cookies(), crypto
- **Route**: Next.js App Router path: '/sign-in', deep link: '/auth/callback'
- **Animation**: Button press → loading spinner, then fade transition
- **PKCE**: Implement SHA256 code challenge, store code_verifier in httpOnly cookie
- **Deep Link**: Configure on both iOS (custom scheme) and Android (app links)

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).