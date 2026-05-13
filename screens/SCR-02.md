# SCR-02: Onboarding Walkthrough

## Meta
| Key | Value |
|-----|-------|
| **Screen ID** | SCR-02 |
| **Group** | Module A: Onboarding |
| **Module** | Module A: Onboarding & Auth |
| **Platform** | Web (Responsive, PWA-ready) |
| **Auth Required** | No |
| **Service** | profile-svc |
| **Nav From** | SCR-01 |
| **Nav To** | SCR-03 |

## Architecture Context
- **API Gateway**: HTTPS / WSS
- **Backend Service**: Auth Service (Go/Gin), Room Service (Go/Fiber), Profile Service (Go/Fiber)
- **Cache Layer**: Redis (sessions, rate limit, suggestions cache, online status)
- **Security**: PII regex+ML filter, AES-256-GCM encryption, HMAC-SHA256, PKCE

## Wireframe
```

Page 1:                    Page 2:                  Page 3:
┌─────────────────┐       ┌─────────────────┐      ┌─────────────────┐
│  Find Your      │       │  Connect        │      │  Level Up       │
│  Perfect Match  │       │  Authentically  │      │  Together       │
│                 │       │                 │      │                 │
│   [Image/Icon]  │       │   [Image/Icon]  │      │   [Image/Icon]  │
│                 │       │                 │      │                 │
│ • ◦ ◦ (dots)    │       │ ◦ • ◦ (dots)    │      │ ◦ ◦ • (dots)    │
│                 │       │                 │      │                 │
│ [Skip] [Next]   │       │ [Back] [Next]   │      │ [Back]          │
│                 │       │                 │      │ [Get Started]   │
└─────────────────┘       └─────────────────┘      └─────────────────┘
  
```

## Component Tree
```

OnboardingScreen
├── PageView (controller, onPageChanged)
│   ├── OnboardingPage (page: 0)
│   │   ├── Column
│   │   │   ├── Image/Icon
│   │   │   ├── Text (title, 24sp bold)
│   │   │   └── Text (description, 16sp)
│   ├── OnboardingPage (page: 1)
│   ├── OnboardingPage (page: 2)
│   └── OnboardingPage (page: 3, optional)
├── DotsIndicator
│   └── Dots (animated, current page highlight)
└── BottomButtonRow
    ├── SkipButton (visible on pages 0-2)
    ├── BackButton (visible on pages 1-3)
    ├── NextButton (visible on pages 0-2)
    └── GetStartedButton (visible on page 3 only)
  
```

## Data Models (TypeScript)
```typescript

class OnboardingPage {
  final int pageIndex;
  final String titleKey;
  final String descriptionKey;
  final String imagePath;
  final String backgroundColor;

  OnboardingPage({
    required this.pageIndex,
    required this.titleKey,
    required this.descriptionKey,
    required this.imagePath,
    required this.backgroundColor,
  });
}

class OnboardingState {
  final int currentPage;
  final bool onboardingCompleted;

  OnboardingState({
    required this.currentPage,
    required this.onboardingCompleted,
  });
}
  
```

## State Management (Zustand + TanStack Query)
```typescript

final onboardingStateProvider = Zustand store<OnboardingNotifier, OnboardingState>(
  (ref) => OnboardingNotifier(ref),
);

class OnboardingNotifier extends StateNotifier<OnboardingState> {
  final Ref ref;

  OnboardingNotifier(this.ref)
    : super(OnboardingState(currentPage: 0, onboardingCompleted: false));

  void goToPage(int pageIndex) {
    state = state.copyWith(currentPage: pageIndex);
  }

  Future<void> completeOnboarding() async {
    final prefs = await localStorage.getInstance();
    await prefs.setBool('onboarding_completed', true);
    state = state.copyWith(onboardingCompleted: true);
  }

  void skipOnboarding() => completeOnboarding();
}
  
```

## States

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Page 0 | App first launch | Show first onboarding page | Title + image + [Skip] [Next] |
| Page 1-2 | User swiped right | Update dot indicator | Back button becomes visible |
| Page 3 | User on last page | Change NextButton to GetStartedButton | [Get Started] button visible |
| Completed | User taps GetStarted | Save onboarding_completed = true | Navigate to SCR-03 |
  

## Actions & Events

| Action | Trigger | Handler | API Call | Next Screen | Error Handling |
|--------|---------|---------|----------|-------------|----------------|
| Next Page | Tap "Next" button | PageController.nextPage() | - | Current + 1 | - |
| Previous Page | Tap "Back" button | PageController.previousPage() | - | Current - 1 | - |
| Skip Onboarding | Tap "Skip" button | completeOnboarding() | - | SCR-03 | Save pref locally |
| Complete | Tap "Get Started" | completeOnboarding() + navigate | - | SCR-03 | - |
| Page Changed | Swipe left/right | Update currentPage state | - | - | Update dot indicator |
  

## API Endpoints

| Method | Endpoint | Service | Request Body | Response (200) | Error Codes |
|--------|----------|---------|-------------|----------------|-------------|
| (None) | - | - | - | - | - |
  

## API Request/Response Examples
```json

// No API calls for onboarding
// All data stored locally in localStorage
// Key: 'onboarding_completed' = true (boolean)
  
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| (None) | - | - | Client-side only, no DB queries |
  

## DB Query Patterns
```sql

-- No database queries for onboarding walkthrough
-- localStorage used instead: onboarding_completed (boolean)
  
```

## Business Rules

1. Phải có tối thiểu 3 trang walkthrough, tối đa 5 trang
2. Chỉ hiển thị nút "Skip" trên các trang 0-2, không hiển thị trên trang cuối cùng
3. Nút "Get Started" chỉ xuất hiện trên trang cuối cùng
4. Không được gọi bất kỳ API nào trong màn hình walkthrough
5. Cất flag 'onboarding_completed' vào localStorage ngay sau khi hoàn thành
6. Không bao giờ hiển thị PII trong nội dung onboarding
7. Hỗ trợ i18n (đa ngôn ngữ) cho tất cả tiêu đề và mô tả
  

## Error Handling

| Error | HTTP Code | User Message (VI) | Action |
|-------|-----------|-------------------|--------|
| SharedPrefs Fail | - | (Silent failure) | Log error, continue to SCR-03 |
  

## Navigation Guards
```typescript

// Check if onboarding already completed
Route segment (file-based)(
  path: '/onboarding',
  builder: (context, state) => const OnboardingScreen(),
  redirect: (context, state) async {
    final prefs = await localStorage.getInstance();
    final completed = prefs.getBool('onboarding_completed') ?? false;
    if (completed) return '/sign-in';
    return null;
  },
),
  
```

## Web Implementation Notes (Next.js 14)

- **File**: src/app/onboarding/onboarding/page.tsx
- **Widgets**: PageView, DotsIndicator, button / Link, ElevatedButton, Image
- **State**: onboardingStateProvider
- **Packages**: @tanstack/react-query + zustand, localStorage, next-intl
- **Route**: Next.js App Router path: '/onboarding'
- **Animation**: PageView smooth scroll, dot fade animation
- **i18n**: Use next-intl with intl package

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).