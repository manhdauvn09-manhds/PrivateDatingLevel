// SCR-17 — Friend rooms list (`/rooms`).
// Layout from app/(app)/layout.tsx; do NOT wrap AppShell here.
"use client";

import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useFriendRooms } from "@/hooks/use-rooms";

export default function RoomsListPage() {
  const { data, isLoading, isError, refetch } = useFriendRooms();

  if (isLoading) return <LoadingPage />;
  if (isError || !data) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <EmptyState
          title="Không tải được danh sách phòng"
          description="Thử lại sau ít phút."
          action={<Button onClick={() => void refetch()}>Thử lại</Button>}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <PageHeader title="Phòng trò chuyện" description="Các kết nối đang hoạt động." />
      {data.rooms.length === 0 ? (
        <EmptyState
          title="Chưa có phòng nào"
          description="Khi bạn nhận một lời mời và chấp nhận, phòng sẽ xuất hiện ở đây."
        />
      ) : (
        <ul className="space-y-2">
          {data.rooms.map((r) => (
            <li key={r.room_id}>
              <Link
                href={`/rooms/${encodeURIComponent(r.room_id)}`}
                className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 hover:bg-accent"
              >
                <PrivateAvatar
                  nickname={r.partner_nickname ?? "?"}
                  src={r.partner_avatar_url}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">
                      {r.partner_nickname ?? "Ẩn danh"}
                    </p>
                    <Badge variant="secondary" className="text-xs">
                      Cấp {r.current_level}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    Bắt đầu cấp: {new Date(r.level_started_at).toLocaleDateString("vi-VN")}
                  </p>
                </div>
                {r.unread_count && r.unread_count > 0 ? (
                  <Badge variant="destructive" className="ml-2">
                    {r.unread_count}
                  </Badge>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
