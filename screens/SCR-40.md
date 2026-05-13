# SCR-40: Appeal Submission

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-40 |
| Group | Module I: Safety |
| Module | Module I: Safety |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 (suspended user) |
| Backend Service | admin-svc |
| Navigate From | SCR-39 |
| Navigate To | SCR-39 (back) |

## Architecture Context

**API Gateway**: Kong
**Backend Service**: admin-svc (receives appeals)
**Security**: JWT RS256 (suspended user scope)
**Database**: dating_zone.appeals (user_id, reason, status, created_at, reviewed_at, reviewer_note)

## Wireframe

```
┌─────────────────────────────┐
│  Submit Appeal              │
│  ← Back                     │
├─────────────────────────────┤
│                             │
│  Explain why your           │
│  account should be          │
│  unsuspended.              │
│                             │
│  📝 Appeal Reason           │
│  [TextField (max 1000)]     │
│  [100/1000 chars]           │
│                             │
│  Previous Appeals:          │
│  - Status: Pending (3 days) │
│  - Submitted: 2026-04-10    │
│                             │
│  [Submit Appeal]            │
│  [← Back]                   │
│                             │
└─────────────────────────────┘
```

## Component Tree (React)

```
AppealScreen
├── Scaffold
│   ├── AppBar ("Submit Appeal")
│   │   └── BackButton
│   ├── SingleChildScrollView
│   │   └── Column
│   │       ├── Text ("Explain your appeal...")
│   │       ├── TextField (maxLines: 8, maxLength: 1000)
│   │       ├── Divider
│   │       ├── Text ("Previous Appeals")
│   │       ├── PreviousAppealsList
│   │       │   └── AppealTile (status, submitted_at)
│   │       ├── Divider
│   │       └── ElevatedButton (Submit)
│   └── BottomNav component (md:hidden) (disabled)
```

## Data Models (TypeScript)

```typescript
// appeal.ts
class Appeal {
  final String id;
  final String userId;
  final String reason;
  final String status; // pending, approved, denied
  final DateTime createdAt;
  final DateTime? reviewedAt;
  final String? reviewerNote;

  const Appeal({
    required this.id,
    required this.userId,
    required this.reason,
    required this.status,
    required this.createdAt,
    this.reviewedAt,
    this.reviewerNote,
  });

  Duration get pendingDuration {
    final reviewed = reviewedAt ?? DateTime.now();
    return reviewed.difference(createdAt);
  }

  factory Appeal.fromJson(Map<String, dynamic> json) {
    return Appeal(
      id: json['id'],
      userId: json['user_id'],
      reason: json['reason'],
      status: json['status'],
      createdAt: DateTime.parse(json['created_at']),
      reviewedAt: json['reviewed_at'] != null ? DateTime.parse(json['reviewed_at']) : null,
      reviewerNote: json['reviewer_note'],
    );
  }
}
```

## State Management (TanStack Query / Zustand)

```typescript
// appeal.store.ts
final appealReasonProvider = StateProvider<String>((ref) => '');

final previousAppealsProvider = useQuery hook<List<Appeal>>((ref) async {
  final repository = queryClient.getQueryData / useStore(appealRepositoryProvider);
  return repository.getPreviousAppeals();
});

final submitAppealProvider = useQuery hook.family<Appeal, String>(
  (ref, reason) async {
    final repository = queryClient.getQueryData / useStore(appealRepositoryProvider);
    return repository.submitAppeal(reason: reason);
  },
);

class AppealRepository {
  Future<void> submitAppeal({required String reason}) async {
    final response = await http.post(
      Uri.parse('https://api.example.com/api/v1/appeals'),
      headers: {...authHeaders},
      body: jsonEncode({'reason': reason}),
    );
    if (response.statusCode != 201) {
      throw AppealSubmissionException(response.body);
    }
  }
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Typing | User enters text | Local state update | Character count updates |
| Ready | Reason filled > 20 chars | Submit button enabled | Button color changes |
| Submitting | User taps submit | Call API | Loading spinner |
| Success | API 201 | Appeal created | Toast "Appeal submitted" |
| Error | API fails | Show error | Retry button |
| Existing | Already has pending appeal | Show notification | Submit disabled |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Type Reason | User inputs text | - | - | UI update |
| Submit Appeal | User taps button | POST /api/v1/appeals | Appeal{} | SCR-39 |
| Load Previous | Screen init | GET /api/v1/appeals/history | Appeal[] | - |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| POST | /api/v1/appeals | admin-svc | {reason} | {id, status: "pending", created_at} | 400 (existing appeal), 401, 413 (text too long) |
| GET | /api/v1/appeals/history | admin-svc | - | {appeals: Appeal[]} | 401 |

## API Request/Response Examples

```json
// POST /api/v1/appeals
Request: { "reason": "I did not violate the guidelines. This is a misunderstanding." }
Response: {
  "id": "appeal_001",
  "status": "pending",
  "created_at": "2026-04-13T12:30:00Z"
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| appeals | dating_zone | user_id, reason, status, created_at, reviewed_at, reviewer_note | Appeal records |

## DB Query Patterns

```sql
-- Insert new appeal
INSERT INTO appeals (user_id, reason, status, created_at)
VALUES (?, ?, 'pending', NOW());

-- Check for existing active appeal
SELECT COUNT(*) FROM appeals WHERE user_id = ? AND status IN ('pending', 'reviewing');

-- Get appeal history for user
SELECT * FROM appeals WHERE user_id = ? ORDER BY created_at DESC LIMIT 10;
```

## Business Rules (Vietnamese)

- Appeal: tối thiểu 20 ký tự, tối đa 1000 ký tự
- Chỉ được phép 1 active appeal (pending/reviewing) tại 1 thời điểm
- Admin xem xét trong 7 ngày
- Nếu approved: unsuspend account ngay
- Nếu denied: người dùng có thể appeal lại sau 14 ngày
- Hiển thị lịch sử appeal (tối đa 10 bản ghi)

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Too Short | 400 | "Appeal must be at least 20 characters" | Stay on screen |
| Existing Appeal | 400 | "You already have a pending appeal" | Show existing appeal |
| Unauthorized | 401 | "Session expired" | Logout |
| Server Error | 500 | "Failed to submit appeal" | Retry |

## Navigation Guards

- Require suspended user auth
- Back → SCR-39
- Cannot navigate elsewhere until appeal dismissed

## Web Implementation Notes (Next.js 14)

- Use TextField with maxLength=1000 to show character counter
- Disable submit button until reason >= 20 chars
- Show previous appeals list (read-only)
- Implement character counter display
- Add confirmation dialog before submit
- Show success toast with appeal ID
- Analytics: track appeal submissions (funnel)

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).