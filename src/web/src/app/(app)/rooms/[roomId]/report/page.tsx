// SCR-29 — Report User page (dedicated route `/rooms/[roomId]/report`).
// Wraps the existing ReportFlowScreen component; passes the room's partner as the reported user.
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { ReportFlowScreen } from "@/components/report/report-flow-screen";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { Button } from "@/components/ui/button";
import { useFriendRoom } from "@/hooks/use-rooms";

export default function RoomReportPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const roomId = params.roomId ?? "";
  const room = useFriendRoom(roomId);

  if (!roomId) return null;
  if (room.isLoading) return <LoadingPage />;
  if (room.isError || !room.data || !room.data.partner_id) {
    return (
      <main className="mx-auto max-w-md p-6">
        <EmptyState
          title="Không xác định được người để báo cáo"
          description="Có thể phòng không còn tồn tại."
          action={
            <Button asChild>
              <Link href="/rooms">Về danh sách phòng</Link>
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <ReportFlowScreen
      reportedUser={room.data.partner_id}
      onDone={() => router.replace(`/rooms/${encodeURIComponent(roomId)}`)}
    />
  );
}
