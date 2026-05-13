// SCR-15 — Incoming friend requests.
"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Button } from "@/components/ui/button";
import {
  useAcceptRequest,
  useDeclineRequest,
  useIncomingRequests,
} from "@/hooks/use-friend-requests";

function formatRelative(iso: string): string {
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - d) / 60_000));
  if (diffMin < 1) return "vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} giờ trước`;
  const diffD = Math.floor(diffH / 24);
  return `${diffD} ngày trước`;
}

export default function IncomingRequestsPage() {
  const { data, isLoading, isError, refetch } = useIncomingRequests();
  const accept = useAcceptRequest();
  const decline = useDeclineRequest();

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
        title="Chưa có lời mời nào"
        description="Khi có người gửi lời mời, bạn sẽ thấy ở đây."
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
            <PrivateAvatar
              nickname={r.sender_nickname ?? "?"}
              src={r.sender_avatar_url}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{r.sender_nickname ?? "Ẩn danh"}</p>
              {r.intro_message ? (
                <p className="line-clamp-3 text-sm text-muted-foreground">{r.intro_message}</p>
              ) : (
                <p className="text-xs italic text-muted-foreground">(Không kèm lời nhắn)</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">{formatRelative(r.created_at)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() =>
                accept.mutate(
                  { request_id: r.request_id },
                  {
                    onSuccess: () => toast.success("Đã chấp nhận lời mời."),
                    onError: (e) => toast.error(e instanceof Error ? e.message : "Lỗi"),
                  },
                )
              }
              disabled={accept.isPending}
            >
              <Check className="mr-1 h-4 w-4" aria-hidden /> Chấp nhận
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                decline.mutate(
                  { request_id: r.request_id },
                  {
                    onSuccess: () => toast.success("Đã từ chối."),
                    onError: (e) => toast.error(e instanceof Error ? e.message : "Lỗi"),
                  },
                )
              }
              disabled={decline.isPending}
            >
              <X className="mr-1 h-4 w-4" aria-hidden /> Từ chối
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/profile/${encodeURIComponent(r.sender_id)}`}>Xem hồ sơ</Link>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
