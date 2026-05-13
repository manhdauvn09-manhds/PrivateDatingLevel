// SCR-23 — Level Progress banner inside chat. Pure presentational; consumes
// the room's `current_level`/`level_started_at`/`level_eligible_at` fields.
"use client";

import { Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { computeLevelProgress, getLevelInfo } from "@/lib/level/config";
import { cn } from "@/lib/utils";

interface LevelProgressBannerProps {
  level: number;
  levelStartedAt: string;
  levelEligibleAt: string;
  onVoteClick?: () => void;
  className?: string;
}

export function LevelProgressBanner({
  level,
  levelStartedAt,
  levelEligibleAt,
  onVoteClick,
  className,
}: LevelProgressBannerProps) {
  const info = getLevelInfo(level);
  const progress = computeLevelProgress(level, levelStartedAt, levelEligibleAt);

  return (
    <section
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-border bg-card p-3",
        className,
      )}
      aria-label={`Cấp ${level}: ${info.name}`}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs">
            Cấp {level}
          </Badge>
          <span className="text-sm font-semibold">{info.name}</span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Giải thích cấp độ"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Info className="h-3.5 w-3.5" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-xs">
                {info.description}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        {progress.isEligible && level < 5 ? (
          <Button size="sm" onClick={onVoteClick} aria-label="Vote nâng cấp">
            Vote nâng cấp
          </Button>
        ) : null}
      </header>

      {level < 5 ? (
        <>
          <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {progress.isEligible
              ? "Đã đủ điều kiện nâng cấp — chờ cả hai cùng vote."
              : `${progress.daysElapsed}/${progress.daysRequired} ngày · còn ${Math.max(
                  0,
                  progress.daysRequired - progress.daysElapsed,
                )} ngày`}
          </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Đây là cấp cao nhất — bạn đã mở mọi tính năng.
        </p>
      )}
    </section>
  );
}
