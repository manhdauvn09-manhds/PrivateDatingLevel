// SCR-28 — Block User confirm dialog. 2-step gate before destructive block action.
// Block is irreversible from FE side (must be undone via Settings → Block List → Unblock).
"use client";

import { ShieldBan } from "lucide-react";
import { useState } from "react";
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

import { useBlockUser } from "@/hooks/use-block-list";

interface BlockConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** User ID to block (pseudo_id — never email/real name). */
  userId: string;
  /** Display nickname for confirmation copy. */
  nickname?: string;
  onBlocked?: () => void;
}

export function BlockConfirmDialog({
  open,
  onOpenChange,
  userId,
  nickname,
  onBlocked,
}: BlockConfirmDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const block = useBlockUser();

  const handleClose = (next: boolean) => {
    onOpenChange(next);
    if (!next) setAcknowledged(false);
  };

  const handleConfirm = () => {
    block.mutate(userId, {
      onSuccess: () => {
        toast.success(`Đã chặn ${nickname ?? "người dùng"}.`);
        onBlocked?.();
        handleClose(false);
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Chặn thất bại"),
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldBan className="h-5 w-5 text-destructive" aria-hidden />
            Chặn {nickname ?? "người dùng"}?
          </DialogTitle>
          <DialogDescription>
            Khi chặn, hai bạn sẽ không nhìn thấy nhau trong gợi ý và phòng chat
            (nếu có) sẽ đóng lại.
          </DialogDescription>
        </DialogHeader>

        {!acknowledged ? (
          <>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Không thể gửi/nhận lời mời từ người này.</li>
              <li>Tin nhắn/cuộc gọi hiện có sẽ bị chặn ngay lập tức.</li>
              <li>Bạn có thể bỏ chặn ở Settings → Danh sách chặn.</li>
            </ul>
            <DialogFooter>
              <Button variant="outline" onClick={() => handleClose(false)}>
                Huỷ
              </Button>
              <Button variant="destructive" onClick={() => setAcknowledged(true)}>
                Tôi hiểu, tiếp tục
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <p className="text-sm">
              Xác nhận chặn <strong>{nickname ?? "người dùng"}</strong>?
            </p>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setAcknowledged(false)}
                disabled={block.isPending}
              >
                Quay lại
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirm}
                disabled={block.isPending}
              >
                {block.isPending ? "Đang chặn…" : "Chặn"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
