// `/settings/privacy` — Privacy toggles (profile visible, online status, DM open).
// Batch-save pattern: local state until user clicks "Lưu thay đổi".
"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import { usePrivacySettings, useUpdatePrivacy } from "@/hooks/use-account";

const TOGGLES: Array<{
  key: "profile_visible" | "show_online_status" | "dm_requests_open";
  label: string;
  description: string;
}> = [
  {
    key: "profile_visible",
    label: "Hiển thị hồ sơ",
    description: "Tắt → bạn không xuất hiện trong gợi ý.",
  },
  {
    key: "show_online_status",
    label: "Trạng thái online",
    description: "Người khác thấy khi bạn online.",
  },
  {
    key: "dm_requests_open",
    label: "Cho phép gửi lời mời",
    description: "Tắt → chỉ những người ngoài danh sách chặn bị giới hạn.",
  },
];

export default function PrivacyPage() {
  const { data, isLoading } = usePrivacySettings();
  const update = useUpdatePrivacy();
  const [local, setLocal] = useState({
    profile_visible: true,
    show_online_status: true,
    dm_requests_open: true,
  });
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data) {
      setLocal(data);
      setDirty(false);
    }
  }, [data]);

  if (isLoading) return <LoadingPage />;

  const handleToggle = (key: keyof typeof local) => {
    setLocal((prev) => ({ ...prev, [key]: !prev[key] }));
    setDirty(true);
  };

  const handleSave = () => {
    update.mutate(local, {
      onSuccess: () => {
        toast.success("Đã lưu cài đặt riêng tư.");
        setDirty(false);
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Lưu thất bại"),
    });
  };

  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
      <PageHeader title="Quyền riêng tư" backHref="/settings" />

      <Card>
        <CardContent className="space-y-4 p-4">
          {TOGGLES.map((t) => (
            <div key={t.key} className="flex items-start gap-3">
              <div className="flex-1">
                <Label htmlFor={`toggle-${t.key}`} className="text-sm font-medium">
                  {t.label}
                </Label>
                <p className="text-xs text-muted-foreground">{t.description}</p>
              </div>
              <Switch
                id={`toggle-${t.key}`}
                checked={local[t.key]}
                onCheckedChange={() => handleToggle(t.key)}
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
