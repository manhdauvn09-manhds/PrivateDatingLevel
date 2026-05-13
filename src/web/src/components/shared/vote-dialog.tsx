// SCR-24 — Vote dialog. User picks continue/stop, optional 1-5 rating + checklist
// + private note. Stop branch shows confirmation before submit.
"use client";

import { useState } from "react";

import { StopConfirmDialog } from "@/components/shared/stop-confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";

import type { VotePayload } from "@/hooks/use-rooms";

interface VoteDialogProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  level: number;
  pending?: boolean;
  onSubmit: (payload: VotePayload) => void;
}

const CHECKLIST: Array<{ key: keyof VotePayload; label: string }> = [
  { key: "chk_respectful", label: "Tôn trọng lẫn nhau" },
  { key: "chk_communication", label: "Giao tiếp tốt" },
  { key: "chk_compatible", label: "Hợp tính" },
  { key: "chk_shared_values", label: "Cùng giá trị" },
  { key: "chk_trust_building", label: "Xây dựng được lòng tin" },
];

const MAX_NOTES = 500;

export function VoteDialog({ open, onOpenChange, level, pending, onSubmit }: VoteDialogProps) {
  const [vote, setVote] = useState<"continue" | "stop">("continue");
  const [rating, setRating] = useState<number>(4);
  const [notes, setNotes] = useState("");
  const [checks, setChecks] = useState<Partial<Record<keyof VotePayload, boolean>>>({});
  const [confirmStop, setConfirmStop] = useState(false);

  const buildPayload = (): VotePayload => ({
    vote,
    compatibility_rating: rating,
    private_notes: notes.trim() || undefined,
    chk_respectful: checks.chk_respectful,
    chk_communication: checks.chk_communication,
    chk_compatible: checks.chk_compatible,
    chk_shared_values: checks.chk_shared_values,
    chk_trust_building: checks.chk_trust_building,
  });

  const handleSubmit = () => {
    if (vote === "stop") {
      setConfirmStop(true);
      return;
    }
    onSubmit(buildPayload());
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Vote nâng cấp (cấp {level} → {Math.min(level + 1, 5)})</DialogTitle>
            <DialogDescription>
              Cả hai cùng chọn “tiếp tục” thì phòng nâng cấp. Một người chọn “dừng” → phòng đóng vĩnh viễn.
            </DialogDescription>
          </DialogHeader>

          <RadioGroup
            value={vote}
            onValueChange={(v) => setVote(v as "continue" | "stop")}
            className="grid gap-2"
          >
            <Label className="flex items-center gap-2 rounded-md border border-border p-3 text-sm">
              <RadioGroupItem value="continue" /> Tiếp tục — sẵn sàng lên cấp
            </Label>
            <Label className="flex items-center gap-2 rounded-md border border-border p-3 text-sm">
              <RadioGroupItem value="stop" /> Dừng — đóng phòng
            </Label>
          </RadioGroup>

          {vote === "continue" ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="rating" className="text-sm">
                  Đánh giá độ hợp ({rating}/5)
                </Label>
                <input
                  id="rating"
                  type="range"
                  min={1}
                  max={5}
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-full"
                />
                <p className="text-[10px] text-muted-foreground">
                  Riêng tư — đối phương không thấy điểm số của bạn.
                </p>
              </div>

              <fieldset className="grid gap-2">
                <legend className="text-sm font-medium">Bạn cảm thấy phù hợp ở:</legend>
                {CHECKLIST.map((item) => (
                  <Label
                    key={String(item.key)}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Checkbox
                      checked={Boolean(checks[item.key])}
                      onCheckedChange={(v) =>
                        setChecks((c) => ({ ...c, [item.key]: v === true }))
                      }
                    />
                    {item.label}
                  </Label>
                ))}
              </fieldset>
            </>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="notes" className="text-sm">
              Ghi chú riêng (tuỳ chọn)
            </Label>
            <Textarea
              id="notes"
              rows={2}
              maxLength={MAX_NOTES}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Chỉ bạn thấy — giúp bạn nhớ vì sao."
            />
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
              Huỷ
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={pending}
              variant={vote === "stop" ? "destructive" : "default"}
            >
              {vote === "stop" ? "Tiếp tục dừng…" : "Gửi vote"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <StopConfirmDialog
        open={confirmStop}
        onOpenChange={setConfirmStop}
        pending={pending}
        onConfirm={() => {
          setConfirmStop(false);
          onSubmit(buildPayload());
        }}
      />
    </>
  );
}
