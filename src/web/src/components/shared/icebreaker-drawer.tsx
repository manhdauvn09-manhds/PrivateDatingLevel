// SCR-19 — Icebreaker drawer shown inside the chat for L1-L2 only.
// Renders 4 random questions from the static bank; user can re-roll or pick one
// to send as a `content_type: "icebreaker_answer"` message.
"use client";

import { RefreshCw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { pickIcebreakers, type IcebreakerQuestion } from "@/lib/icebreaker/questions";

interface IcebreakerDrawerProps {
  level: number;
  onPick: (question: IcebreakerQuestion) => void;
  /** When true, the trigger is disabled (e.g. level >= 3). */
  disabled?: boolean;
}

export function IcebreakerDrawer({ level, onPick, disabled }: IcebreakerDrawerProps) {
  const [open, setOpen] = useState(false);
  const [seed, setSeed] = useState(0);
  // `seed` + `open` intentionally trigger re-roll on each open / refresh click,
  // even though they are not used inside the body — the dependency change is
  // the whole point.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const questions = useMemo(() => pickIcebreakers(level, 4), [level, seed, open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          aria-label="Mở icebreaker"
        >
          <Sparkles className="mr-1 h-4 w-4" aria-hidden />
          Icebreaker
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Câu hỏi mở chuyện</DialogTitle>
          <DialogDescription>
            Chọn một câu để gửi nhanh. Chỉ khả dụng ở cấp 1–2.
          </DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-2">
          {questions.map((q) => (
            <li key={q.id}>
              <button
                type="button"
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-left text-sm hover:bg-accent"
                onClick={() => {
                  onPick(q);
                  setOpen(false);
                }}
              >
                {q.text}
                <span className="ml-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {q.category}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSeed((s) => s + 1)}
            aria-label="Lấy câu hỏi khác"
          >
            <RefreshCw className="mr-1 h-4 w-4" aria-hidden />
            Đổi câu hỏi
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
