# SCR-44: Admin Analytics Dashboard

## Meta

| Property | Value |
|----------|-------|
| Screen ID | SCR-44 |
| Group | Module J: Admin |
| Module | Module J: Admin |
| Platform | Web (Next.js 14, Responsive, PWA-ready) |
| Auth Scheme | JWT RS256 (admin role) |
| Backend Service | admin-svc |
| Navigate From | Admin Portal |
| Navigate To | SCR-41, SCR-42, SCR-43, SCR-45 |

## Architecture Context

**API Gateway**: Kong (port 8000) with admin auth middleware
**Backend Service**: admin-svc (all admin endpoints)
**Security**: JWT RS256 with admin role claim, ZERO-KNOWLEDGE enforced
**State Management**: TanStack Query v5 (server state) + Zustand (UI state)
**UI Framework**: Next.js 14 + React 18 + TypeScript, shadcn/ui + TailwindCSS
**Router**: Next.js App Router (file-based)
**Charts**: Recharts (SCR-44 only)

## Wireframe

```
Admin Panel Header
[Search/Filter Controls]
┌─────────────────────────────┐
│  Admin Analytics Dashboard            │
│  [Status Filter] [Date Range]│
├─────────────────────────────┤
│  ID    │ Data    │ Status   │
├─────────────────────────────┤
│  ...   │ ...     │ ...      │
│  ...   │ ...     │ ...      │
│  ...   │ ...     │ ...      │
├─────────────────────────────┤
│  [Previous] [Next]          │
└─────────────────────────────┘
```

## Component Tree (React)

```
AdminPage
├── Header
├── FilterBar
│   ├── SearchInput
│   ├── StatusSelect
│   └── DateRangePicker
├── MainContent
│   ├── DataTable
│   │   ├── TableHeader
│   │   ├── TableBody
│   │   │   └── TableRow[] (clickable)
│   │   └── Pagination
│   └── DetailPanel (conditional)
│       ├── HeaderInfo
│       ├── DetailTabs
│       └── ActionButtons
└── Footer
```

## Data Models (TypeScript)

```typescript
// admin-types.ts
export interface AnalyticsMetric {
  id: string;
  createdAt: string;
  updatedAt?: string;
  status?: string;
}

export interface AdminFilter {
  status?: string;
  startDate?: string;
  endDate?: string;
  limit: number;
  offset: number;
}

export interface AdminResponse<T> {
  data: T[];
  total: number;
  hasMore: boolean;
  cursor?: string;
}
```

## State Management (React)

```typescript
// hooks/useAdminData.ts
import { useQuery, useMutation } from '@tanstack/react-query';
import { create } from 'zustand';

// Zustand for UI state
export const useAdminStore = create((set) => ({
  filter: { status: 'all', startDate: null, endDate: null },
  setFilter: (filter) => set({ filter }),
  selectedId: null,
  setSelectedId: (id) => set({ selectedId: id }),
}));

// TanStack Query for server state
export function useAdminList(filter: AdminFilter) {
  return useQuery({
    queryKey: ['admin', filter],
    queryFn: async () => {
      const response = await fetch(
        `/admin/api/v1/...${new URLSearchParams(filter)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!response.ok) throw new Error('Failed to fetch');
      return response.json() as Promise<AdminResponse<T>>;
    },
  });
}

export function useAdminAction(actionFn: () => Promise<any>) {
  return useMutation({
    mutationFn: actionFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });
}
```

## States Table

| State | Condition | Behavior | UI Change |
|-------|-----------|----------|-----------|
| Loading | Initial load or filter change | Fetch data | Loading spinner |
| Loaded | Data fetched successfully | Display table | Table visible |
| Empty | No results match filter | Show empty state | "No records found" |
| Selecting | User clicks row | Load detail panel | Side panel opens |
| Acting | User executes action | Call mutation API | Loading state |
| Success | Action completed | Cache invalidate | Toast notification |
| Error | API error | Show error message | Retry button |

## Actions & Events Table

| Action | Trigger | API Call | Response | Navigation |
|--------|---------|----------|----------|------------|
| Filter | User changes filter | GET /admin/api/v1/...?filter=... | List updated | - |
| Sort | User clicks column header | GET (with sort param) | Re-sort | - |
| Select Row | User clicks row | - | Detail panel opens | - |
| Execute Action | User clicks action button | PUT/POST /admin/api/v1/.../action | {success: true} | List refreshes |
| Paginate | User clicks next/prev | GET (with offset) | Next page loaded | - |

## API Endpoints Table

| Method | Endpoint | Service | Request | Response | Errors |
|--------|----------|---------|---------|----------|--------|
| GET | /admin/api/v1/... | admin-svc | {filter, limit, offset} | AdminResponse<T> | 401, 403, 500 |
| PUT/POST | /admin/api/v1/.../action | admin-svc | {action_param} | {success: true} | 400, 401, 403, 500 |

## API Request/Response Examples

```json
// GET /admin/api/v1/reports?status=pending&limit=20&offset=0
{
  "data": [
    {
      "id": "report_001",
      "reporter_pseudo_id": "...hash...",
      "reported_pseudo_id": "...hash...",
      "reason": "Harassment",
      "status": "pending",
      "created_at": "2026-04-13T10:00:00Z"
    }
  ],
  "total": 145,
  "hasMore": true
}

// PUT /admin/api/v1/reports/report_001/action
Request: { "action": "suspend", "duration_days": 7 }
Response: { "success": true, "updated_at": "2026-04-13T11:00:00Z" }
```

## Database Tables

| Table | Schema | Fields Used | Purpose |
|-------|--------|-------------|---------|
| reports  | dating_zone | Various | Admin queries |
| users | identity_zone/dating_zone | pseudo_id (ZERO-KNOWLEDGE) | User info (hashed) |

## DB Query Patterns

```sql
-- Admin queries use aggregation and ZERO-KNOWLEDGE filtering
-- Direct user PII never exposed in admin API response
-- Use: pseudo_id (hash), level, status counts only
SELECT COUNT(*) as total FROM users WHERE status = ?;
```

## Business Rules (Vietnamese)

- Tất cả admin screens yêu cầu JWT token có role = 'admin'
- ZERO-KNOWLEDGE: chỉ hiển thị pseudo_id (hash), không có PII
- Tất cả hành động admin được log trong moderation_log table
- API responses: dữ liệu aggregate only, không user details
- Pagination: default limit 20, max 100
- Filters: status, date range, search (case-insensitive)

## Error Handling

| Error | HTTP Code | Message | Action |
|--------|-----------|---------|--------|
| Unauthorized | 401 | "Invalid admin token" | Redirect to login |
| Forbidden | 403 | "Insufficient permissions" | Show error modal |
| Not Found | 404 | "Record not found" | Refresh table |
| Validation Error | 400 | "Invalid parameters" | Show inline error |
| Server Error | 500 | "Server error" | Retry button |

## Navigation Guards

- Require admin role in JWT
- Check token expiry on mount
- Redirect to login if unauthorized
- All navigation within admin panel only

## Implementation Notes (React)

- Use shadcn/ui <Table>, <Select>, <DatePicker> components
- Implement virtualized table (react-window) for large datasets (1000+ rows)
- Use TanStack Query for caching & background refetch
- Zustand for filter state (persist to localStorage)
- Implement debounced search (300ms)
- Add analytics: track admin actions (heatmap)
- Error boundary wrapper for safety
- Implement request cancel on component unmount

---

> **Lưu ý v2.0 (Web)**: File này đã được chuyển từ spec Flutter sang **Next.js 14 (Web)**.
> Một số tham chiếu tự động (widget names, file paths, package names) có thể chỉ là gợi ý gần đúng.
> Khi implement, tham khảo bảng mapping chi tiết và quy ước chuẩn ở **[WEB_FRONTEND_DESIGN.md](../WEB_FRONTEND_DESIGN.md)** (mục 9 — Mapping Flutter → Next.js).