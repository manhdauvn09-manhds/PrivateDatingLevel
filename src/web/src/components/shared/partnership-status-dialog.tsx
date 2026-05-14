// SCR-31 — Partnership Status dialog (per-room view inside chat at Level 5).
// Typed properly via PartnershipEnvelope; surfaces unavailable partner branch as well.
"use client";

import { Heart } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

import { useDissolvePartnership, usePartnership } from "@/hooks/use-partnership";

interface PartnershipStatusDialogProps {
  roomId: string;
  open: boolean;
  onClose: () => void;
  /** Notified with ISO timestamp when dissolve succeeds. */
  onDissolved?: (dissolvedAt: string) => void;
  /** Notified when partner became unavailable (deactivated). */
  onPartnerUnavailable?: () => void;
}

function formatDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("vi-VN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export function PartnershipStatusDialog({
  roomId,
  open,
  onClose,
  onDissolved,
  onPartnerUnavailable,
}: PartnershipStatusDialogProps) {
  const { data, isLoading, isError } = usePartnership(roomId);
  const dissolve = useDissolvePartnership(roomId);

  const handleDissolve = () => {
    dissolve.mutate(undefined, {
      onSuccess: (res) => {
        toast.success("Đã huỷ ghép đôi.");
        onDissolved?.(res.dissolved_at);
        onClose();
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Huỷ ghép đôi thất bại"),
    });
  };

  // Partner unavailable → surface via parent callback so chat can swap to SCR-35.
  // Side-effect MUST live in useEffect, not in render (would loop on re-render).
  useEffect(() => {
    if (open && data?.data.status === "partner_unavailable") {
      onPartnerUnavailable?.();
    }
  }, [open, data?.data.status, onPartnerUnavailable]);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Heart className="h-5 w-5 text-rose-500" aria-hidden />
            Trạng thái ghép đôi
          </DialogTitle>
          <DialogDescription>
            Thông tin ghép đôi của bạn trong phòng này.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : isError || !data ? (
          <p className="text-sm text-muted-foreground">Không thể tải trạng thái.</p>
        ) : data.data.partnered ? (
          <div className="space-y-1 text-sm">
            <p>
              Đã ghép đôi với{" "}
              <strong>{data.data.partner_nickname ?? "Đối tác"}</strong>.
            </p>
            <p className="text-muted-foreground">Từ ngày: {formatDate(data.data.since)}</p>
          </div>
        ) : data.data.status === "partner_unavailable" ? (
          <p className="text-sm">
            Đối tác hiện không khả dụng. Bạn có thể huỷ ghép đôi để quay lại tìm hiểu
            người khác.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Bạn chưa ghép đôi trong phòng này.
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={dissolve.isPending}>
            Đóng
          </Button>
          {data?.data.partnered || data?.data.status === "partner_unavailable" ? (
            <Button
              variant="destructive"
              onClick={handleDissolve}
              disabled={dissolve.isPending}
            >
              {dissolve.isPending ? "Đang huỷ…" : "Huỷ ghép đôi"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
