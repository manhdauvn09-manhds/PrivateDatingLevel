// SCR-35 — Partner Unavailable dialog. Neutral, zero-knowledge messaging when
// partner has deactivated their account. Does NOT leak the reason (only "không khả dụng").
"use client";

import { UserX } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PartnerUnavailableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called when user chooses to dissolve and return to discovery. */
  onDissolve?: () => void;
  pending?: boolean;
}

export function PartnerUnavailableDialog({
  open,
  onOpenChange,
  onDissolve,
  pending,
}: PartnerUnavailableDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserX className="h-5 w-5 text-muted-foreground" aria-hidden />
            Đối tác hiện không khả dụng
          </DialogTitle>
          <DialogDescription>
            Đối tác của bạn tạm thời không khả dụng. Vì lý do riêng tư, chúng tôi không
            chia sẻ chi tiết. Bạn có thể huỷ ghép đôi để quay lại tìm hiểu người khác.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Để sau
          </Button>
          {onDissolve ? (
            <Button variant="destructive" onClick={onDissolve} disabled={pending}>
              {pending ? "Đang huỷ…" : "Huỷ ghép đôi"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
