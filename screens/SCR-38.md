# SCR-38: Report Flow

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-38 |
| Group | Module I: Safety |
| Module | Module I: Safety |
| Platform | Web (Next.js 14, Responsive) |
| Auth Scheme | JWT RS256 |
| Backend Service | admin-svc |
| Navigate From | SCR-18 (message context), SCR-26 (user context) |
| Navigate To | SCR-18 (success) |

## Architecture Context

**API Gateway**: Kong
**Backend Service**: admin-svc (receives reports)
**Security**: JWT RS256, PII filter applied to description (but allowed for admin review)
**Image Upload**: S3-compatible storage for evidence screenshots
**Database**: dating_zone.reports (reporter_id, reported_user_id, reason, description, evidence_urls, status, created_at)

## Wireframe

```
┌─────────────────────────────┐
│  Report Flow - Step 1/4     │
│  ← Cancel                   │
├─────────────────────────────┤
│  Report User @alice         │
│                             │
│  Select Reason:             │
│  ○ Harassment               │
│  ○ Spam                     │
│  ○ Fake Profile             │
│  ○ Inappropriate Content    │
│  ○ PII Sharing              │
│  ○ Other                    │
│                             │
│  [Next Step]                │
├─────────────────────────────┤
│  Step 1/4  ========-------- │
└─────────────────────────────┘
```

## Component Tree (React)

```
ReportFlowScreen
├── Scaffold
│   ├── AppBar ("Report User")
│   ├── Stepper
│   │   ├── Step 1: Select Reason
│   │   │   └── RadioListTile[] (Harassment, Spam, etc.)
│   │   ├── Step 2: Description
│   │   │   └── TextField (max 1000 chars)
│   │   ├── Step 3: Evidence (Optional)
│   │   │   └── ImagePicker + PreviewGallery
│   │   └── Step 4: Confirm & Submit
│   │       └── ReviewSummary + [Submit] Button
│   └── BottomNav component (md:hidden) (disabled)
```

## Data Models (TypeScript)

```typescript
// report.ts
class Report {
  final String id;
  final String reporterId;
  final String reportedUserId;
  final String? roomId;
  final String reason;
  final String description;
  final List<String> evidenceUrls;
  final String status;
  final DateTime createdAt;

  const Report({
    required this.id,
    required this.reporterId,
    required this.reportedUserId,
    this.roomId,
    required this.reason,
    required this.description,
    required this.evidenceUrls,
    required this.status,
    required this.createdAt,
  });

  factory Report.fromJson(Map<String, dynamic> json) {
    return Report(
      id: json['id'],
      reporterId: json['reporter_id'],
      reportedUserId: json['reported_user_id'],
      roomId: json['room_id'],
      reason: json['reason'],
      description: json['description'],
      evidenceUrls: List<String>.from(json['evidence_urls'] ?? []),
      status: json['status'],
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'reporter_id': reporterId,
    'reported_user_id': reportedUserId,
    'room_id': roomId,
    'reason': reason,
    'description': description,
    'evidence_urls': evidenceUrls,
    'status': status,
    'created_at': createdAt.toIso8601String(),
  };
}
```

## State Management (TanStack Query / Zustand)

```typescript
// report.store.ts
final reportFormProvider = Zustand store<
    ReportFormNotifier,
    ReportFormState>((ref) {
  return ReportFormNotifier();
});

class ReportFormState {
  final int currentStep;
  final String? selectedReason;
  final String description;
  final List<File> evidenceFiles;

  ReportFormState({
    this.currentStep = 0,
    this.selectedReason,
    this.description = '',
    this.evidenceFiles = const [],
  });

  ReportFormState copyWith({
    int? currentStep,
    String? selectedReason,
    String? description,
    List<File>? evidenceFiles,
  }) {
    return ReportFormState(
      currentStep: currentStep ?? this.currentStep,
      selectedReason: selectedReason ?? this.selectedReason,
      description: description ?? this.description,
      evidenceFiles: evidenceFiles ?? this.evidenceFiles,
    );
  }
}

class ReportFormNotifier extends StateNotifier<ReportFormState> {
  ReportFormNotifier() : super(ReportFormState());

  void setReason(String reason) {
    state = state.copyWith(selectedReason: reason);
  }

  void setDescription(String desc) {
    state = state.copyWith(description: desc);
  }

  void addEvidence(File file) {
    final updated = [...state.evidenceFiles, file];
    state = state.copyWith(evidenceFiles: updated);
  }

  void nextStep() {
    state = state.copyWith(currentStep: state.currentStep + 1);
  }

  void previousStep() {
    state = state.copyWith(currentStep: state.currentStep - 1);
  }
}

final submitReportProvider = useQuery hook.family<Report, (String, String)>(
  (ref, params) async {
    final (reportedUserId, roomId) = params;
    final form = queryClient.getQueryData / useStore(reportFormProvider);
    final repository = queryClient.getQueryData / useStore(reportRepositoryProvider);
    return repository.submitReport(
      reportedUserId: reportedUserId,
      roomId: roomId,
      reason: form.selectedReason!,
      description: form.description,
      evidenceFiles: form.evidenceFiles,
    );
  },
);
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Step 1 | Initial | Reason selection | Radio buttons visible |
| Step 2 | Reason selected | Description text | TextArea visible |
| Step 3 | Description filled | Evidence upload | ImagePicker visible |
| Step 4 | Optional evidence | Review & submit | Summary + submit button |
| Submitting | User submits | Upload evidence → API call | Loading spinner |
| Success | API 200 | Report created | Success toast → SCR-18 |
| Error | API fails | Show error message | Retry button |

## Actions & Events Table

| Action | Trigger | Operation | Response | Navigation |
|--------|---------|-----------|----------|------------|
| Select Reason | User taps radio | Update form state | Next enabled | - |
| Type Description | User enters text | Validate max 1000 chars | - | - |
| Add Evidence | User picks image | Upload to S3 → get URL | URL added to form | - |
| Remove Evidence | User removes item | Delete from form | Item removed | - |
| Submit Report | User taps submit | POST /api/v1/reports | Report{} | SCR-18 |
| Cancel | User taps cancel | Confirm → discard | All cleared | SCR-18 |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| POST | /api/v1/reports | admin-svc | {reported_user_id, room_id, reason, description, evidence_urls} | {id, status: "pending", created_at} | 400, 401, 413 (file too large) |
| POST | /api/v1/reports/upload-evidence | admin-svc | multipart/form-data (file) | {url: string} | 400, 413 |

## API Request/Response Examples

```json
// POST /api/v1/reports
{
  "reported_user_id": "user_alice",
  "room_id": "room_123",
  "reason": "Harassment",
  "description": "User sent inappropriate messages.",
  "evidence_urls": ["https://s3.../evidence_1.png", "https://s3.../evidence_2.png"]
}
Response: {
  "id": "report_001",
  "status": "pending",
  "created_at": "2026-04-13T12:00:00Z"
}
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| reports | dating_zone | reporter_id, reported_user_id, room_id, reason, description, evidence_urls, status, created_at | Store all reports |
| users | dating_zone | id, nickname | Reporter & reported user lookup |

## DB Query Patterns

```sql
-- Insert report
INSERT INTO reports (reporter_id, reported_user_id, room_id, reason, description, evidence_urls, status, created_at)
VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW());

-- List reports for admin (SCR-41)
SELECT * FROM reports WHERE status IN ('pending', 'reviewing') ORDER BY created_at DESC LIMIT 20;
```

## Business Rules (Vietnamese)

- Lý do báo cáo: Harassment, Spam, Fake Profile, Inappropriate Content, PII Sharing, Other
- Mô tả: tối đa 1000 ký tự
- Bằng chứng: tối đa 3 ảnh, kích thước tối đa 5MB mỗi ảnh
- Báo cáo lưu với status = 'pending' (chờ admin xem xét)
- Một người dùng có thể báo cáo cùng một người khác nhiều lần (không duplicate check)
- PII filter áp dụng khi lưu (nhưng cho phép quản trị viên xem)
- Sau submit: show toast "Cảm ơn báo cáo của bạn. Chúng tôi sẽ xem xét."

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Missing Reason | 400 | "Please select a reason" | Stay on step 1 |
| Missing Description | 400 | "Description required" | Stay on step 2 |
| File Too Large | 413 | "Image too large (max 5MB)" | Retry upload |
| Network Error | - | "Failed to submit report" | Retry |
| Unauthorized | 401 | "Session expired" | Login |

## Navigation Guards

- Require auth token
- If suspended → SCR-39
- Cancel → Back to caller (SCR-18 or SCR-26)

## Web Implementation Notes (Next.js 14)

- Use image_picker for evidence selection
- Implement file upload to S3 with progress indicator
- Validate image size client-side before upload
- Show evidence preview in step 3
- Implement stepper UI with step validation
- Add "discard changes" confirmation if user navigates back
- Show success toast with animation
- Analytics: track report reasons (funnel analysis for admins)

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).