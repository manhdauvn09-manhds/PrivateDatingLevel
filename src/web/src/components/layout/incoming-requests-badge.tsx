// Topbar pill linking to /requests/incoming with live count badge.
"use client";

import { UserPlus } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { useIncomingCount } from "@/hooks/use-friend-requests";

export function IncomingRequestsBadge() {
  const count = useIncomingCount();
  return (
    <Link
      href="/requests/incoming"
      className="relative inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
      aria-label={`Lời mời đến (${count})`}
    >
      <UserPlus className="h-3.5 w-3.5" aria-hidden />
      <span className="hidden sm:inline">Lời mời</span>
      {count > 0 ? (
        <Badge variant="destructive" className="h-4 min-w-4 px-1 text-[10px] leading-none">
          {count > 99 ? "99+" : count}
        </Badge>
      ) : null}
    </Link>
  );
}
