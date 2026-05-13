// SwipeDeck — top card draggable left/right; threshold triggers skip/like.
// Keep the topology minimal: only the top card has motion state; the next one
// peeks behind. Everything else is rendered by the parent.
"use client";

import { motion, type PanInfo, useMotionValue, useTransform } from "framer-motion";
import { Check, X } from "lucide-react";
import { useState } from "react";

import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import type { SuggestionCard as SuggestionCardModel } from "@/app/api/matching/suggestions/route";

const SWIPE_THRESHOLD = 120;

interface SwipeDeckProps {
  cards: SuggestionCardModel[];
  onLike: (card: SuggestionCardModel) => void;
  onSkip: (card: SuggestionCardModel) => void;
  onTap: (card: SuggestionCardModel) => void;
}

export function SwipeDeck({ cards, onLike, onSkip, onTap }: SwipeDeckProps) {
  // Render the top 3 cards for visual depth; older ones unmount.
  const visible = cards.slice(0, 3);

  return (
    <div className="relative mx-auto h-[520px] w-full max-w-sm">
      {visible
        .slice()
        .reverse()
        .map((card, idx) => {
          const isTop = idx === visible.length - 1;
          return (
            <DeckCard
              key={card.pseudo_id}
              card={card}
              isTop={isTop}
              depth={visible.length - 1 - idx}
              onLike={() => onLike(card)}
              onSkip={() => onSkip(card)}
              onTap={() => onTap(card)}
            />
          );
        })}
    </div>
  );
}

interface DeckCardProps {
  card: SuggestionCardModel;
  isTop: boolean;
  depth: number;
  onLike: () => void;
  onSkip: () => void;
  onTap: () => void;
}

function DeckCard({ card, isTop, depth, onLike, onSkip, onTap }: DeckCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-15, 15]);
  const likeOpacity = useTransform(x, [40, 140], [0, 1]);
  const skipOpacity = useTransform(x, [-140, -40], [1, 0]);
  const [exitX, setExitX] = useState(0);

  function handleDragEnd(_e: unknown, info: PanInfo) {
    if (info.offset.x > SWIPE_THRESHOLD) {
      setExitX(400);
      onLike();
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      setExitX(-400);
      onSkip();
    }
  }

  // Stack peek effect.
  const peekScale = 1 - depth * 0.04;
  const peekY = depth * 8;

  return (
    <motion.div
      className="absolute inset-0"
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : 0,
        zIndex: 10 - depth,
      }}
      initial={{ scale: peekScale, y: peekY }}
      animate={{ scale: peekScale, y: peekY, x: exitX }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      drag={isTop ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.7}
      onDragEnd={isTop ? handleDragEnd : undefined}
    >
      <Card className="h-full overflow-hidden shadow-lg">
        <CardContent className="flex h-full flex-col gap-4 p-5">
          <div className="flex items-center gap-3">
            <PrivateAvatar nickname={card.nickname} src={card.avatar_url} size="lg" />
            <div className="flex-1">
              <p className="text-lg font-semibold">{card.nickname}</p>
              <p className="text-xs text-muted-foreground">
                {card.age_bucket} · {card.goal}
              </p>
            </div>
            <Badge variant="default" className="text-base">
              {card.compatibility_score}%
            </Badge>
          </div>

          <button
            type="button"
            className="flex-1 rounded-md border border-dashed text-sm text-muted-foreground hover:bg-accent"
            onClick={isTop ? onTap : undefined}
            disabled={!isTop}
          >
            Xem hồ sơ chi tiết
          </button>

          <section className="space-y-1">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Sở thích chung
            </p>
            <div className="flex flex-wrap gap-1">
              {card.shared_interests.length === 0 ? (
                <span className="text-xs text-muted-foreground">—</span>
              ) : (
                card.shared_interests.slice(0, 6).map((it) => (
                  <Badge key={it.interest_id} variant="secondary" className="text-xs">
                    {it.interest_name}
                  </Badge>
                ))
              )}
            </div>
          </section>

          {isTop ? (
            <div className="mt-auto flex items-center justify-around gap-3">
              <Button variant="outline" size="lg" onClick={onSkip} aria-label="Bỏ qua">
                <X className="h-5 w-5" aria-hidden />
              </Button>
              <Button size="lg" onClick={onLike} aria-label="Thích">
                <Check className="h-5 w-5" aria-hidden />
              </Button>
            </div>
          ) : null}
        </CardContent>

        {isTop ? (
          <>
            <motion.div
              style={{ opacity: likeOpacity }}
              className="pointer-events-none absolute right-6 top-6 rounded border-2 border-emerald-500 px-3 py-1 text-emerald-600"
            >
              THÍCH
            </motion.div>
            <motion.div
              style={{ opacity: skipOpacity }}
              className="pointer-events-none absolute left-6 top-6 rounded border-2 border-rose-500 px-3 py-1 text-rose-600"
            >
              BỎ QUA
            </motion.div>
          </>
        ) : null}
      </Card>
    </motion.div>
  );
}
