// Friend requests tabs layout — covers /requests/incoming + /requests/sent.
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { useIncomingRequests, useSentRequests } from "@/hooks/use-friend-requests";
import { cn } from "@/lib/utils";

import type { ReactNode } from "react";

export default function RequestsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: incoming } = useIncomingRequests();
  const { data: sent } = useSentRequests();

  const tabs = [
    { href: "/requests/incoming", label: "Đến", count: incoming?.total ?? 0 },
    { href: "/requests/sent", label: "Đã gửi", count: sent?.total ?? 0 },
  ];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <PageHeader title="Lời mời kết bạn" description="Quản lý yêu cầu kết nối." />
      <nav role="tablist" aria-label="Friend requests tabs" className="flex gap-2 border-b border-border">
        {tabs.map((t) => {
          const active = pathname?.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              role="tab"
              aria-selected={active}
              className={cn(
                "inline-flex items-center gap-2 px-3 py-2 text-sm font-medium",
                active
                  ? "border-b-2 border-primary text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {t.count > 0 ? (
                <Badge variant="secondary" className="h-5 min-w-5 px-1 text-xs">
                  {t.count}
                </Badge>
              ) : null}
            </Link>
          );
        })}
      </nav>
      {children}
    </main>
  );
}
