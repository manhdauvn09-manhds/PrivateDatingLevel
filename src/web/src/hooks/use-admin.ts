// PHASE-17c — Admin hooks. ALL responses are zero-knowledge:
// BE must strip PII (email, phone, real name) before returning to admin endpoints.
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ky, { HTTPError } from "ky";

// ---------- Types ----------

export interface AdminStats {
  active_users: number;
  pending_reports: number;
  partnerships_active: number;
  reports_resolved_24h: number;
}

export type ReportStatus = "pending" | "under_review" | "resolved" | "dismissed";

export type ReportReason =
  | "harassment"
  | "spam"
  | "pii_exposure_attempt"
  | "identity_reveal_attempt"
  | "inappropriate_content"
  | "fake_profile"
  | "other";

export interface ReportRow {
  report_id: string;
  reporter_id: string; // pseudo_id only
  reported_id: string; // pseudo_id only
  reason: ReportReason;
  status: ReportStatus;
  created_at: string;
  reviewed_by?: string;
  reviewed_at?: string;
}

export interface ReportsListResponse {
  reports: ReportRow[];
  total: number;
  cursor?: string;
}

export interface AdminUserDetail {
  user_id: string; // pseudo_id
  nickname: string;
  status: "active" | "partnered" | "deactivated" | "suspended" | "paused";
  active_strikes: number;
  created_at: string;
  last_seen_at?: string;
  /** Recent moderation events on this user (zero PII). */
  timeline: Array<{
    at: string;
    kind: "report_filed" | "strike_issued" | "warning_issued" | "status_changed";
    detail: string;
  }>;
}

export interface AuditLogRow {
  log_id: string;
  actor_type: "user" | "admin" | "system";
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  created_at: string;
}

export interface AuditLogResponse {
  logs: AuditLogRow[];
  cursor?: string;
}

// ---------- Helper ----------

async function unwrap<T>(p: Promise<unknown>): Promise<T> {
  try {
    return (await p) as T;
  } catch (err) {
    if (err instanceof HTTPError) {
      const body = await err.response
        .json()
        .catch(() => ({}) as { error?: string; message?: string });
      throw new Error(body?.message ?? body?.error ?? `HTTP ${err.response.status}`);
    }
    throw err;
  }
}

// ---------- Dashboard ----------

export function useAdminStats() {
  return useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => unwrap<AdminStats>(ky.get("/api/admin/stats").json()),
    staleTime: 60_000,
  });
}

// ---------- Reports ----------

export function useReports(filters: { status?: ReportStatus; cursor?: string }) {
  return useQuery({
    queryKey: ["admin", "reports", filters.status ?? "all", filters.cursor ?? "head"],
    queryFn: () => {
      const params: Record<string, string> = {};
      if (filters.status) params.status = filters.status;
      if (filters.cursor) params.cursor = filters.cursor;
      return unwrap<ReportsListResponse>(
        ky.get("/api/admin/reports", { searchParams: params }).json(),
      );
    },
    staleTime: 30_000,
  });
}

export function useResolveReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      report_id: string;
      action: "resolve" | "dismiss";
      notes?: string;
    }) =>
      unwrap<{ status: "ok" }>(
        ky
          .post(`/api/admin/reports/${encodeURIComponent(input.report_id)}/resolve`, {
            json: { action: input.action, notes: input.notes },
          })
          .json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "reports"] });
    },
  });
}

// ---------- User detail / moderation ----------

export function useAdminUser(userId: string) {
  return useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: () =>
      unwrap<AdminUserDetail>(
        ky.get(`/api/admin/users/${encodeURIComponent(userId)}`).json(),
      ),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useUserModerationAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      user_id: string;
      action: "warning" | "strike_1" | "strike_2" | "temp_ban" | "permanent_ban" | "unsuspend";
      reason: string;
    }) =>
      unwrap<{ status: "ok" }>(
        ky
          .post(`/api/admin/users/${encodeURIComponent(input.user_id)}/moderate`, {
            json: { action: input.action, reason: input.reason },
          })
          .json(),
      ),
    onSuccess: (_res, input) => {
      void qc.invalidateQueries({ queryKey: ["admin", "user", input.user_id] });
      void qc.invalidateQueries({ queryKey: ["admin", "reports"] });
    },
  });
}

// ---------- Audit log ----------

export function useAuditLogs(filters: { cursor?: string; actor_type?: string }) {
  return useQuery({
    queryKey: ["admin", "audit", filters.actor_type ?? "all", filters.cursor ?? "head"],
    queryFn: () => {
      const params: Record<string, string> = {};
      if (filters.cursor) params.cursor = filters.cursor;
      if (filters.actor_type) params.actor_type = filters.actor_type;
      return unwrap<AuditLogResponse>(
        ky.get("/api/admin/audit", { searchParams: params }).json(),
      );
    },
    staleTime: 60_000,
  });
}
