import React from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface DissolvedPartnershipDialogProps {
  open: boolean;
  dissolvedAt: string;
  onClose: () => void;
}

export function DissolvedPartnershipDialog({ open, dissolvedAt, onClose }: DissolvedPartnershipDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogTitle>Đã hủy ghép đôi</DialogTitle>
        <div>Đã hủy vào: {dissolvedAt}</div>
        <div>Bạn có thể quay lại hẹn hò.</div>
        <div className="mt-4">
          <Button onClick={onClose}>Quay lại hẹn hò</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
