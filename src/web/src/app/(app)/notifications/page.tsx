// SCR-36 — Notifications list (`/notifications`).
// Filter unread/all, mark single + mark-all-read, deep-link via type.
"use client";

import { Bell, Check, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useRealtimeNotifications,
  type NotificationEntity,
  type NotificationType,
} from "@/hooks/use-notifications";

/** Deep-link by type — keep in sync with schema notifications.type ENUM. */
function deepLinkFor(n: NotificationEntity): string | null {
  const data = n.data_json as { room_id?: string; user_id?: string } | undefined;
  switch (n.type) {
    case "friend_request_received":
      return "/requests/incoming";
    case "friend_request_accepted":
    case "new_message":
    case "voice_call_incoming":
    case "level_progressed":
    case "level_stopped":
    case "level_vote_ready":
    case "reveal_request":
    case "reveal_accepted":
    case "commit_request":
    case "commit_accepted":
    case "schedule_date_request":
      return data?.room_id ? `/rooms/${encodeURIComponent(data.room_id)}` : null;
    case "room_closed":
      return data?.room_id ? `/rooms/${encodeURIComponent(data.room_id)}/closed` : null;
    case "partner_unavailable":
      return "/partnership";
    case "re_verify_due":
      return "/verification/reverify";
    case "account_warning":
    case "account_suspended":
      return "/settings/account";
    default:
      return null;
  }
}

function formatRel(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return "";
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return "vừa xong";
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

export default function NotificationsPage() {
  const [tab, setTab] = useState<"all" | "unread">("all");
  const { data, isLoading } = useNotifications();
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  // Realtime: when SSE pushes a new notification, also toast it.
  useRealtimeNotifications({
    onIncoming: (n) => toast(n.title, { description: n.body }),
  });

  const items = useMemo(() => {
    const list = data?.notifications ?? [];
    return tab === "unread" ? list.filter((n) => !n.is_read) : list;
  }, [data, tab]);

  const handleMarkAll = () => {
    markAllRead.mutate(undefined, {
      onSuccess: (res) => toast.success(`Đã đánh dấu đã đọc ${res.marked} thông báo.`),
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Đánh dấu thất bại"),
    });
  };

  if (isLoading) return <LoadingPage />;

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Thông báo"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkAll}
            disabled={!data?.unread_count || markAllRead.isPending}
          >
            <CheckCheck className="mr-1 h-4 w-4" aria-hidden />
            Đánh dấu hết
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as "all" | "unread")}>
        <TabsList>
          <TabsTrigger value="all">Tất cả</TabsTrigger>
          <TabsTrigger value="unread">
            Chưa đọc {data?.unread_count ? `(${data.unread_count})` : ""}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={tab === "unread" ? "Không có thông báo chưa đọc" : "Chưa có thông báo"}
          description="Khi có hoạt động mới, bạn sẽ thấy ở đây."
        />
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {items.map((n) => {
              const link = deepLinkFor(n);
              const inner = (
                <div
                  className={`flex items-start gap-3 p-4 ${n.is_read ? "opacity-70" : ""}`}
                >
                  <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary"
                    style={{ visibility: n.is_read ? "hidden" : "visible" }}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{n.title}</p>
                    <p className="text-xs text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {formatRel(n.created_at)} · {labelForType(n.type)}
                    </p>
                  </div>
                  {!n.is_read ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Đánh dấu đã đọc"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        markRead.mutate(n.notification_id);
                      }}
                    >
                      <Check className="h-4 w-4" aria-hidden />
                    </Button>
                  ) : null}
                </div>
              );
              return (
                <li key={n.notification_id}>
                  {link ? (
                    <Link
                      href={link}
                      className="block hover:bg-muted/40"
                      onClick={() => {
                        if (!n.is_read) markRead.mutate(n.notification_id);
                      }}
                    >
                      {inner}
                    </Link>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </main>
  );
}

function labelForType(t: NotificationType): string {
  switch (t) {
    case "friend_request_received":
    case "friend_request_accepted":
    case "friend_request_declined":
      return "Lời mời";
    case "new_message":
      return "Tin nhắn";
    case "level_vote_ready":
    case "level_progressed":
    case "level_stopped":
      return "Vote / Cấp";
    case "room_closed":
      return "Phòng đóng";
    case "voice_call_incoming":
      return "Cuộc gọi";
    case "reveal_request":
    case "reveal_accepted":
    case "commit_request":
    case "commit_accepted":
    case "schedule_date_request":
    case "partner_unavailable":
      return "Ghép đôi";
    case "re_verify_due":
      return "Xác minh";
    case "account_warning":
    case "account_suspended":
      return "Tài khoản";
    default:
      return "Hệ thống";
  }
}

