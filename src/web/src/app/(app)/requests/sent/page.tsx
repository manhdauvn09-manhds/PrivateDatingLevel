// SCR-16 — Sent (outgoing) friend requests.
"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Button } from "@/components/ui/button";
import { useCancelRequest, useSentRequests } from "@/hooks/use-friend-requests";

export default function SentRequestsPage() {
  const { data, isLoading, isError, refetch } = useSentRequests();
  const cancel = useCancelRequest();

  if (isLoading) return <LoadingPage />;
  if (isError || !data) {
    return (
      <EmptyState
        title="Không tải được lời mời"
        description="Thử lại sau ít phút."
        action={<Button onClick={() => void refetch()}>Thử lại</Button>}
      />
    );
  }
  if (data.requests.length === 0) {
    return (
      <EmptyState
        title="Bạn chưa gửi lời mời nào"
        description="Hãy khám phá trang Gợi ý để tìm bạn mới."
      />
    );
  }

  return (
    <ul className="space-y-3">
      {data.requests.map((r) => (
        <li
          key={r.request_id}
          className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 text-card-foreground shadow-sm"
        >
          <div className="flex items-start gap-3">
            <PrivateAvatar nickname={r.receiver_nickname ?? "?"} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{r.receiver_nickname ?? "Ẩn danh"}</p>
              {r.intro_message ? (
                <p className="line-clamp-3 text-sm text-muted-foreground">{r.intro_message}</p>
              ) : null}
              <p className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">
                Trạng thái: {r.status}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                cancel.mutate(
                  { request_id: r.request_id },
                  {
                    onSuccess: () => toast.success("Đã hủy lời mời."),
                    onError: (e) => toast.error(e instanceof Error ? e.message : "Lỗi"),
                  },
                )
              }
              disabled={cancel.isPending}
            >
              <X className="mr-1 h-4 w-4" aria-hidden /> Hủy
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/profile/${encodeURIComponent(r.receiver_id)}`}>Xem hồ sơ</Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
