// PHASE-19a — Push notification opt-in toggle.
// Lives in /settings/notifications. Surfaces 3 states: unsupported / denied / supported.
"use client";

import { BellOff, BellRing } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import {
  usePushInfo,
  useSubscribePush,
  useUnsubscribePush,
  useVapidPublicKey,
} from "@/hooks/use-push";

export function PushToggle() {
  const push = usePushInfo();
  const vapid = useVapidPublicKey();
  const subscribe = useSubscribePush();
  const unsubscribe = useUnsubscribePush();

  const handleSubscribe = () => {
    if (!vapid.data?.vapid_public_key) {
      toast.error("Chưa tải được khoá VAPID, thử lại.");
      return;
    }
    subscribe.mutate(vapid.data.vapid_public_key, {
      onSuccess: () => {
        toast.success("Đã bật thông báo đẩy trên thiết bị này.");
        void push.refetch();
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Đăng ký thất bại"),
    });
  };

  const handleUnsubscribe = () => {
    unsubscribe.mutate(undefined, {
      onSuccess: () => {
        toast.success("Đã tắt thông báo đẩy.");
        void push.refetch();
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Huỷ đăng ký thất bại"),
    });
  };

  const handleToggle = (next: boolean) => {
    if (next) handleSubscribe();
    else handleUnsubscribe();
  };

  if (!push.supported) {
    return (
      <Card>
        <CardContent className="flex items-start gap-3 p-4">
          <BellOff className="mt-1 h-4 w-4 text-muted-foreground" aria-hidden />
          <div className="flex-1">
            <p className="text-sm font-medium">Thông báo đẩy</p>
            <p className="text-xs text-muted-foreground">
              Trình duyệt không hỗ trợ — dùng trên Chrome/Edge/Firefox.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (push.permission === "denied") {
    return (
      <Card className="border-amber-500/40">
        <CardContent className="flex items-start gap-3 p-4">
          <BellOff className="mt-1 h-4 w-4 text-amber-500" aria-hidden />
          <div className="flex-1">
            <p className="text-sm font-medium">Thông báo đẩy bị chặn</p>
            <p className="text-xs text-muted-foreground">
              Bạn đã từ chối quyền thông báo. Bật lại trong cài đặt trình duyệt
              (Site settings → Notifications).
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const pending = subscribe.isPending || unsubscribe.isPending || vapid.isLoading;

  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-4">
        <BellRing className="mt-1 h-4 w-4 text-primary" aria-hidden />
        <div className="flex-1">
          <Label htmlFor="push-toggle" className="text-sm font-medium">
            Thông báo đẩy
          </Label>
          <p className="text-xs text-muted-foreground">
            Nhận tin nhắn/lời mời cả khi tab đóng. Chỉ áp dụng trên thiết bị này.
          </p>
          {push.subscribed ? (
            <Button
              variant="link"
              className="h-auto p-0 text-xs"
              onClick={handleUnsubscribe}
              disabled={pending}
            >
              Tắt thông báo
            </Button>
          ) : null}
        </div>
        <Switch
          id="push-toggle"
          checked={push.subscribed}
          disabled={pending}
          onCheckedChange={handleToggle}
          aria-label="Bật/tắt thông báo đẩy"
        />
      </CardContent>
    </Card>
  );
}
