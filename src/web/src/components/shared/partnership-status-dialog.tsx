import React from 'react';
import { usePartnership, useDissolvePartnership } from '@/hooks/use-partnership';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface PartnershipStatusDialogProps {
  roomId: string;
  open: boolean;
  onClose: () => void;
}

export function PartnershipStatusDialog({ roomId, open, onClose }: PartnershipStatusDialogProps) {
  const { data, isLoading, isError } = usePartnership(roomId);
  const dissolve = useDissolvePartnership(roomId);

  const handleDissolve = async () => {
    try {
      await dissolve.mutateAsync();
      toast.success('Đã hủy ghép đôi thành công.');
      onClose();
    } catch {
      toast.error('Có lỗi xảy ra. Thử lại?');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogTitle>Trạng thái ghép đôi</DialogTitle>
        {isLoading ? (
          <div>Đang tải...</div>
        ) : isError ? (
          <div>Không thể tải trạng thái.</div>
        ) : data && (data as any).data?.partnered ? (
          <div>
            <div>Đã ghép đôi với <b>{(data as any).data.partnerName}</b></div>
            <div>Từ ngày: {(data as any).data.since}</div>
            <div className="flex gap-2 mt-4">
              <Button variant="destructive" onClick={handleDissolve} disabled={dissolve.status === 'pending'}>
                Hủy ghép đôi
              </Button>
              <Button onClick={onClose}>Đóng</Button>
            </div>
          </div>
        ) : (
          <div>Bạn chưa ghép đôi với ai.</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
