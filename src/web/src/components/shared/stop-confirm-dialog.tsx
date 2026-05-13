// SCR-26 — Final confirmation before sending vote=stop. Irreversible.
"use client";

import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface StopConfirmDialogProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  pending?: boolean;
  onConfirm: () => void;
}

export function StopConfirmDialog({
  open,
  onOpenChange,
  pending,
  onConfirm,
}: StopConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
            Xác nhận dừng phòng
          </DialogTitle>
          <DialogDescription>
            Phòng sẽ đóng vĩnh viễn và không thể mở lại. Lịch sử trò chuyện sẽ
            không truy cập được. Bạn có chắc chắn?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Quay lại
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            Dừng phòng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
