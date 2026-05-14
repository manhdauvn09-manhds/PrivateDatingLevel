// SCR-33 — Commit Request dialog. IRREVERSIBLE: user must type the exact phrase
// to confirm. Server is the source of truth for "both committed" → partnership creation.
"use client";

import { AlertTriangle } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useCommitRequest } from "@/hooks/use-partnership";

const CONFIRM_PHRASE = "CAM KẾT";

interface CommitRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId: string;
  /** Optional — called when partnership was actually created (both sides committed). */
  onPartnershipCreated?: () => void;
}

export function CommitRequestDialog({
  open,
  onOpenChange,
  roomId,
  onPartnershipCreated,
}: CommitRequestDialogProps) {
  const [phrase, setPhrase] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const commit = useCommitRequest(roomId);

  const reset = () => {
    setPhrase("");
    setAcknowledged(false);
  };

  const handleClose = (next: boolean) => {
    onOpenChange(next);
    if (!next) reset();
  };

  const handleConfirm = () => {
    if (phrase.trim() !== CONFIRM_PHRASE) {
      toast.error(`Vui lòng nhập đúng "${CONFIRM_PHRASE}" để xác nhận.`);
      return;
    }
    commit.mutate(undefined, {
      onSuccess: (res) => {
        if (res.partnership_created) {
          toast.success("Đã tạo ghép đôi! Các phòng kết bạn khác sẽ tự đóng.");
          onPartnershipCreated?.();
        } else {
          toast.success("Đã ghi nhận cam kết. Chờ đối phương cũng cam kết.");
        }
        handleClose(false);
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Cam kết thất bại"),
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" aria-hidden />
            Cam kết ghép đôi
          </DialogTitle>
          <DialogDescription>
            Hành động này <strong>không thể hoàn tác bằng FE</strong>. Khi cả hai cùng
            cam kết, hệ thống sẽ tạo ghép đôi và <strong>tự động đóng tất cả phòng kết
            bạn khác</strong>.
          </DialogDescription>
        </DialogHeader>

        {!acknowledged ? (
          <div className="space-y-3">
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Bạn không thể nhận lời mời kết bạn mới sau khi ghép đôi.</li>
              <li>Huỷ ghép đôi cần thao tác riêng tại trang Ghép đôi.</li>
              <li>Cả hai vẫn ẩn danh đến khi cả hai chọn lộ diện.</li>
            </ul>
            <DialogFooter>
              <Button variant="outline" onClick={() => handleClose(false)}>
                Huỷ
              </Button>
              <Button variant="destructive" onClick={() => setAcknowledged(true)}>
                Tôi hiểu, tiếp tục
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="commit-phrase">
                Nhập <strong>{CONFIRM_PHRASE}</strong> để xác nhận
              </Label>
              <Input
                id="commit-phrase"
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                placeholder={CONFIRM_PHRASE}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setAcknowledged(false)}
                disabled={commit.isPending}
              >
                Quay lại
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirm}
                disabled={commit.isPending || phrase.trim() !== CONFIRM_PHRASE}
              >
                {commit.isPending ? "Đang gửi…" : "Cam kết"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
