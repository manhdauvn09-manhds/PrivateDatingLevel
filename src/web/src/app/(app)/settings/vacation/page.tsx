// SCR-39 — Vacation mode toggle (`/settings/vacation`).
// While ON: user hidden from discovery, no new suggestion impressions, friends remain.
"use client";

import { Plane } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useSetVacation, useVacation } from "@/hooks/use-account";

export default function VacationPage() {
  const status = useVacation();
  const update = useSetVacation();

  const handleToggle = (next: boolean) => {
    update.mutate(next, {
      onSuccess: () =>
        toast.success(next ? "Đã bật chế độ tạm nghỉ." : "Đã tắt chế độ tạm nghỉ."),
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Cập nhật thất bại"),
    });
  };

  const enabled = status.data?.vacation_mode ?? false;
  const startedAt = status.data?.vacation_started_at;

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Chế độ tạm nghỉ" backHref="/settings" />

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-start gap-3">
            <Plane className="mt-1 h-5 w-5 text-primary" aria-hidden />
            <div className="flex-1">
              <p className="text-sm font-medium">Tạm nghỉ</p>
              <p className="text-xs text-muted-foreground">
                Khi bật: bạn không xuất hiện trong gợi ý mới. Bạn bè hiện có và phòng chat
                vẫn giữ nguyên. Không ảnh hưởng đến ghép đôi nếu đã có.
              </p>
            </div>
            <Switch
              checked={enabled}
              onCheckedChange={handleToggle}
              disabled={status.isLoading || update.isPending}
              aria-label="Bật/tắt chế độ tạm nghỉ"
            />
          </div>

          {enabled && startedAt ? (
            <p className="text-xs text-muted-foreground">
              Đang tạm nghỉ từ {new Date(startedAt).toLocaleDateString("vi-VN")}.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Button asChild variant="outline">
        <a href="/settings">Quay lại Cài đặt</a>
      </Button>
    </main>
  );
}
