// SCR-34 — Partnership Confirmed page (`/partnership`).
// Cross-room single source of truth: one user has at most one active partnership.
// Uses /api/partnership/me; supports dissolve via per-room dissolve route.
"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { PartnerUnavailableDialog } from "@/components/shared/partner-unavailable-dialog";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { useDissolvePartnership, useMyPartnership } from "@/hooks/use-partnership";

export default function PartnershipPage() {
  const { data, isLoading, isError, refetch } = useMyPartnership();
  const roomId = data?.data.room_id ?? "";
  const dissolve = useDissolvePartnership(roomId);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [unavailableOpen, setUnavailableOpen] = useState(false);

  // Auto-open the partner-unavailable dialog if backend signals it.
  useEffect(() => {
    if (data?.data.status === "partner_unavailable") {
      setUnavailableOpen(true);
    }
  }, [data?.data.status]);

  const handleDissolve = () => {
    if (!roomId) {
      toast.error("Không xác định được phòng ghép đôi.");
      return;
    }
    dissolve.mutate(undefined, {
      onSuccess: () => {
        toast.success("Đã huỷ ghép đôi.");
        setConfirmOpen(false);
        setUnavailableOpen(false);
        void refetch();
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Huỷ ghép đôi thất bại"),
    });
  };

  if (isLoading) return <LoadingPage />;

  if (isError) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <EmptyState
          title="Không tải được trạng thái ghép đôi"
          description="Vui lòng thử lại."
          action={<Button onClick={() => void refetch()}>Thử lại</Button>}
        />
      </main>
    );
  }

  if (!data?.data.partnered) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <EmptyState
          title="Bạn chưa có ghép đôi"
          description="Khi cả hai cùng cam kết ở cấp 5, ghép đôi sẽ tự tạo."
          action={
            <Button asChild>
              <Link href="/home">Khám phá</Link>
            </Button>
          }
        />
      </main>
    );
  }

  const { partner_nickname, partner_avatar_url, since } = data.data;

  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Heart className="h-5 w-5 text-rose-500" aria-hidden />
            Ghép đôi đã xác nhận
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <PrivateAvatar
              nickname={partner_nickname ?? "?"}
              src={partner_avatar_url}
              size="md"
            />
            <div>
              <p className="text-base font-semibold">{partner_nickname ?? "Đối tác"}</p>
              {since ? (
                <p className="text-xs text-muted-foreground">
                  Từ {new Date(since).toLocaleDateString("vi-VN")}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {roomId ? (
              <Button asChild variant="outline">
                <Link href={`/rooms/${encodeURIComponent(roomId)}`}>Mở phòng chat</Link>
              </Button>
            ) : null}
            <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
              Huỷ ghép đôi
            </Button>
          </div>

          {confirmOpen ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="mb-2">
                Huỷ ghép đôi sẽ kết thúc mối liên kết. Bạn có thể tìm hiểu người khác sau
                khi huỷ. Tiếp tục?
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmOpen(false)}
                  disabled={dissolve.isPending}
                >
                  Không
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleDissolve}
                  disabled={dissolve.isPending}
                >
                  {dissolve.isPending ? "Đang huỷ…" : "Huỷ"}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <PartnerUnavailableDialog
        open={unavailableOpen}
        onOpenChange={setUnavailableOpen}
        onDissolve={handleDissolve}
        pending={dissolve.isPending}
      />
    </main>
  );
}
