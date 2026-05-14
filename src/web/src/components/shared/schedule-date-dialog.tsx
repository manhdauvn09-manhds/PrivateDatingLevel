// SCR-32 — Schedule Date dialog (anonymous: venue type + time slot + optional notes).
// Identity stays masked; backend enforces PII filter on `notes`. Only available at Level 5.
"use client";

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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";

import { useScheduleDate, type ScheduleDateRequest } from "@/hooks/use-partnership";

interface ScheduleDateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId: string;
}

const VENUES: Array<{ value: ScheduleDateRequest["venue_type"]; label: string }> = [
  { value: "cafe", label: "Quán cà phê" },
  { value: "restaurant", label: "Nhà hàng" },
  { value: "walk", label: "Đi dạo" },
  { value: "online_call", label: "Gặp online" },
];

const MAX_NOTES = 300;

/** ISO datetime-local helper — returns rounded next-hour for the picker default. */
function defaultSlot(): string {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  // datetime-local needs local-tz, no seconds, no Z
  const pad = (n: number) => `${n}`.padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleDateDialog({ open, onOpenChange, roomId }: ScheduleDateDialogProps) {
  const [venue, setVenue] = useState<ScheduleDateRequest["venue_type"]>("cafe");
  const [slot, setSlot] = useState<string>(defaultSlot());
  const [notes, setNotes] = useState("");
  const schedule = useScheduleDate(roomId);

  const handleSubmit = () => {
    if (!slot) {
      toast.error("Vui lòng chọn thời điểm.");
      return;
    }
    // Convert datetime-local (local tz) → ISO. `new Date(localStr)` interprets as local.
    const scheduledAt = new Date(slot).toISOString();
    if (new Date(scheduledAt).getTime() <= Date.now() + 60 * 60 * 1000) {
      toast.error("Thời điểm phải cách hiện tại ít nhất 1 giờ.");
      return;
    }
    const payload: ScheduleDateRequest = {
      venue_type: venue,
      scheduled_at: scheduledAt,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };
    schedule.mutate(payload, {
      onSuccess: (res) => {
        toast.success(
          res.awaiting_partner
            ? "Đã gửi đề xuất, chờ đối phương xác nhận."
            : "Đã chốt lịch hẹn!",
        );
        onOpenChange(false);
        // Reset only the changeable fields; keep venue choice for quick re-propose.
        setNotes("");
      },
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : "Gửi đề xuất thất bại"),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hẹn gặp</DialogTitle>
          <DialogDescription>
            Đề xuất một địa điểm và thời gian. Danh tính vẫn được ẩn cho đến khi cả hai
            đồng ý lộ diện.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Loại địa điểm</legend>
            <RadioGroup
              value={venue}
              onValueChange={(v) => setVenue(v as ScheduleDateRequest["venue_type"])}
              className="grid grid-cols-2 gap-2"
            >
              {VENUES.map((v) => (
                <div key={v.value} className="flex items-center gap-2">
                  <RadioGroupItem id={`venue-${v.value}`} value={v.value} />
                  <Label htmlFor={`venue-${v.value}`} className="text-sm font-normal">
                    {v.label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>

          <div className="space-y-1">
            <Label htmlFor="schedule-slot">Thời điểm</Label>
            <Input
              id="schedule-slot"
              type="datetime-local"
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Phải cách hiện tại ít nhất 1 giờ.
            </p>
          </div>

          <div className="space-y-1">
            <Label htmlFor="schedule-notes">Ghi chú (tuỳ chọn)</Label>
            <Textarea
              id="schedule-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={MAX_NOTES}
              rows={3}
              placeholder="Không chia sẻ SĐT, email — danh tính giữ ẩn."
            />
            <p className="text-right text-xs text-muted-foreground">
              {notes.length}/{MAX_NOTES}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={schedule.isPending}
          >
            Huỷ
          </Button>
          <Button onClick={handleSubmit} disabled={schedule.isPending}>
            {schedule.isPending ? "Đang gửi…" : "Gửi đề xuất"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
