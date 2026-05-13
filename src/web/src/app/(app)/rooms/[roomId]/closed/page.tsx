// SCR-27 — Room closed terminal screen. Shows reason + back link.
"use client";

import { ArrowLeft, ShieldOff } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { Button } from "@/components/ui/button";
import { useFriendRoom } from "@/hooks/use-rooms";

const REASON_LABEL: Record<string, string> = {
  vote_stop: "Một bên đã chọn dừng phòng.",
  inactivity: "Phòng đóng do không hoạt động.",
  partner_left: "Đối phương đã rời phòng.",
  partner_blocked: "Đối phương đã chặn bạn.",
  admin: "Phòng bị đóng bởi quản trị viên.",
};

export default function RoomClosedPage() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId ?? "";
  const room = useFriendRoom(roomId);

  if (!roomId) return null;
  if (room.isLoading) return <LoadingPage />;

  const reason = room.data?.close_reason ?? "vote_stop";
  const description = REASON_LABEL[reason] ?? "Phòng đã đóng.";

  return (
    <main className="mx-auto max-w-md p-6">
      <EmptyState
        icon={ShieldOff}
        title="Phòng đã đóng"
        description={description}
        action={
          <div className="flex flex-col gap-2">
            <Button asChild>
              <Link href="/rooms">
                <ArrowLeft className="mr-1 h-4 w-4" aria-hidden />
                Về danh sách phòng
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/home">Quay lại trang chủ</Link>
            </Button>
          </div>
        }
      />
    </main>
  );
}
