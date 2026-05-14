// SCR-37 — Notification Preferences (`/settings/notifications`).
// Per-type toggles. System notifications always enabled per business rule (critical updates).
"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { PushToggle } from "@/components/settings/push-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import {
  useNotificationPrefs,
  useUpdateNotificationPrefs,
  type NotificationPrefs,
} from "@/hooks/use-account";

const TOGGLES: Array<{
  key: keyof NotificationPrefs;
  label: string;
  description: string;
  /** Some toggles cannot be disabled (system updates). */
  forcedOn?: boolean;
}> = [
  {
    key: "messages_enabled",
    label: "Tin nhắn mới",
    description: "Tin nhắn từ phòng kết bạn.",
  },
  {
    key: "requests_enabled",
    label: "Lời mời kết bạn",
    description: "Khi có ai gửi lời mời.",
  },
  {
    key: "votes_enabled",
    label: "Vote & lên cấp",
    description: "Kết quả vote và thay đổi cấp.",
  },
  {
    key: "reverify_enabled",
    label: "Xác minh lại",
    description: "Nhắc khi tới hạn 180 ngày.",
  },
  {
    key: "system_enabled",
    label: "Hệ thống",
    description: "Bảo trì + cập nhật bắt buộc — không thể tắt.",
    forcedOn: true,
  },
];

const DEFAULTS: NotificationPrefs = {
  messages_enabled: true,
  requests_enabled: true,
  votes_enabled: true,
  system_enabled: true,
  reverify_enabled: true,
};

export default function NotificationsPrefsPage() {
  const { data, isLoading } = useNotificationPrefs();
  const update = useUpdateNotificationPrefs();
  const [local, setLocal] = useState<NotificationPrefs>(DEFAULTS);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data) {
      setLocal(data);
      setDirty(false);
    }
  }, [data]);

  if (isLoading) return <LoadingPage />;

  const handleToggle = (key: keyof NotificationPrefs, forcedOn?: boolean) => {
    if (forcedOn) return; // system_enabled always true
    setLocal((prev) => ({ ...prev, [key]: !prev[key] }));
    setDirty(true);
  };

  const handleSave = () => {
    // Enforce system_enabled=true (server validates anyway).
    const payload: NotificationPrefs = { ...local, system_enabled: true };
    update.mutate(payload, {
      onSuccess: () => {
        toast.success("Đã lưu cài đặt thông báo.");
        setDirty(false);
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Lưu thất bại"),
    });
  };

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Thông báo" backHref="/settings" />

      <PushToggle />

      <Card>
        <CardContent className="space-y-4 p-4">
          {TOGGLES.map((t) => (
            <div key={t.key} className="flex items-start gap-3">
              <div className="flex-1">
                <Label htmlFor={`np-${t.key}`} className="text-sm font-medium">
                  {t.label}
                </Label>
                <p className="text-xs text-muted-foreground">{t.description}</p>
              </div>
              <Switch
                id={`np-${t.key}`}
                checked={t.forcedOn ? true : local[t.key]}
                disabled={t.forcedOn}
                onCheckedChange={() => handleToggle(t.key, t.forcedOn)}
                aria-label={t.label}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={!dirty || update.isPending}>
        {update.isPending ? "Đang lưu…" : "Lưu thay đổi"}
      </Button>
    </main>
  );
}
