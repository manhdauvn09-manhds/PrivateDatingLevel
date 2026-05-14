// Topbar pill linking to /notifications with live unread count + realtime SSE subscription.
"use client";

import { Bell } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { useRealtimeNotifications, useUnreadCount } from "@/hooks/use-notifications";

export function NotificationsBadge() {
  const count = useUnreadCount();
  // Subscribe at topbar level so the badge stays fresh across the whole app
  // without each page registering its own SSE handler.
  useRealtimeNotifications();

  return (
    <Link
      href="/notifications"
      className="relative inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
      aria-label={`Thông báo (${count})`}
    >
      <Bell className="h-3.5 w-3.5" aria-hidden />
      <span className="hidden sm:inline">Thông báo</span>
      {count > 0 ? (
        <Badge variant="destructive" className="h-4 min-w-4 px-1 text-[10px] leading-none">
          {count > 99 ? "99+" : count}
        </Badge>
      ) : null}
    </Link>
  );
}
