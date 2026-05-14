// PHASE-17a → PHASE-19c — Report hook (typed + multipart support for evidence).
"use client";

import { useMutation } from "@tanstack/react-query";
import ky, { HTTPError } from "ky";

export type ReportReason =
  | "harassment"
  | "spam"
  | "pii_exposure_attempt"
  | "identity_reveal_attempt"
  | "inappropriate_content"
  | "fake_profile"
  | "other";

export interface ReportRequest {
  /** pseudo_id of the user being reported. */
  reportedUser: string;
  reason: ReportReason;
  description: string;
  /** Up to ~5 images; BE enforces total size + count limits. */
  evidence?: File[];
  /** Optional context room id, when reported via a chat room. */
  roomId?: string;
  /** Optional message id when a specific message is the subject. */
  messageId?: string;
}

export interface ReportResponse {
  status: "ok";
  report_id: string;
}

const REASON_LABELS: Record<ReportReason, string> = {
  harassment: "Quấy rối",
  spam: "Spam",
  pii_exposure_attempt: "Chia sẻ thông tin cá nhân",
  identity_reveal_attempt: "Cố làm lộ danh tính",
  inappropriate_content: "Nội dung không phù hợp",
  fake_profile: "Giả mạo hồ sơ",
  other: "Khác",
};

export const REPORT_REASONS: Array<{ value: ReportReason; label: string }> = (
  Object.keys(REASON_LABELS) as ReportReason[]
).map((k) => ({ value: k, label: REASON_LABELS[k] }));

export function useReportUser() {
  return useMutation({
    mutationFn: async (payload: ReportRequest): Promise<ReportResponse> => {
      try {
        if (payload.evidence && payload.evidence.length > 0) {
          // multipart for evidence files
          const form = new FormData();
          form.append("reportedUser", payload.reportedUser);
          form.append("reason", payload.reason);
          form.append("description", payload.description);
          if (payload.roomId) form.append("roomId", payload.roomId);
          if (payload.messageId) form.append("messageId", payload.messageId);
          for (const f of payload.evidence) form.append("evidence", f, f.name);
          return (await ky
            .post("/api/report", { body: form })
            .json()) as ReportResponse;
        }
        // JSON for the simple case
        return (await ky
          .post("/api/report", {
            json: {
              reportedUser: payload.reportedUser,
              reason: payload.reason,
              description: payload.description,
              roomId: payload.roomId,
              messageId: payload.messageId,
            },
          })
          .json()) as ReportResponse;
      } catch (err) {
        if (err instanceof HTTPError) {
          const body = await err.response
            .json()
            .catch(() => ({}) as { error?: string; message?: string });
          throw new Error(
            body?.message ?? body?.error ?? `HTTP ${err.response.status}`,
          );
        }
        throw err;
      }
    },
  });
}
