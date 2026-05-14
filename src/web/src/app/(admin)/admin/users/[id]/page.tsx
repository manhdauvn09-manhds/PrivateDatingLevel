// SCR-44 — Admin User Detail (`/admin/users/[id]`).
// Zero-PII: nickname + status + strike count + moderation timeline. Never email/phone.
"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAdminUser, useUserModerationAction } from "@/hooks/use-admin";

type Action = "warning" | "strike_1" | "strike_2" | "temp_ban" | "permanent_ban" | "unsuspend";

const ACTIONS: Array<{ value: Action; label: string; destructive?: boolean }> = [
  { value: "warning", label: "Cảnh báo" },
  { value: "strike_1", label: "Strike 1", destructive: true },
  { value: "strike_2", label: "Strike 2", destructive: true },
  { value: "temp_ban", label: "Cấm tạm thời", destructive: true },
  { value: "permanent_ban", label: "Cấm vĩnh viễn", destructive: true },
  { value: "unsuspend", label: "Bỏ cấm" },
];

export default function AdminUserDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = params.id ?? "";
  const { data, isLoading, isError } = useAdminUser(userId);
  const moderate = useUserModerationAction();
  const [action, setAction] = useState<Action>("warning");
  const [reason, setReason] = useState("");

  if (isLoading) return <LoadingPage />;
  if (isError || !data) {
    return (
      <EmptyState
        title="Không tải được người dùng"
        description="Có thể ID không hợp lệ hoặc backend không phản hồi."
      />
    );
  }

  const handleSubmit = () => {
    if (reason.trim().length < 3) {
      toast.error("Lý do phải ≥3 ký tự.");
      return;
    }
    moderate.mutate(
      { user_id: userId, action, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success("Đã ghi nhận hành động moderation.");
          setReason("");
        },
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Thao tác thất bại"),
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title={`@${data.nickname}`} description={`ID: ${data.user_id}`} backHref="/admin/reports" />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              Trạng thái
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge>{data.status}</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              Strikes đang hiệu lực
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{data.active_strikes}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              Tạo lúc
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">
              {new Date(data.created_at).toLocaleString("vi-VN")}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Hành động moderation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {ACTIONS.map((a) => (
              <Button
                key={a.value}
                size="sm"
                variant={action === a.value ? "default" : "outline"}
                onClick={() => setAction(a.value)}
              >
                {a.label}
              </Button>
            ))}
          </div>
          <div className="space-y-1">
            <Label htmlFor="mod-reason">Lý do (bắt buộc, ≥3 ký tự)</Label>
            <Textarea
              id="mod-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Ghi lại lý do; sẽ vào audit_logs (immutable)."
            />
          </div>
          <Button
            variant={ACTIONS.find((a) => a.value === action)?.destructive ? "destructive" : "default"}
            onClick={handleSubmit}
            disabled={moderate.isPending || reason.trim().length < 3}
          >
            {moderate.isPending ? "Đang gửi…" : "Thực hiện"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          {data.timeline.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có sự kiện.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.timeline.map((t, i) => (
                <li key={i} className="border-l-2 border-border pl-3">
                  <p className="text-xs text-muted-foreground">
                    {new Date(t.at).toLocaleString("vi-VN")} · {t.kind}
                  </p>
                  <p>{t.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
