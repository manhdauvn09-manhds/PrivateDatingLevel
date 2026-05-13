// SCR-25 — Level-up reveal overlay. Triggered by WS `level_up` event.
// Uses framer-motion for a simple celebratory animation; no confetti dep added.
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { getLevelInfo } from "@/lib/level/config";

interface LevelUpRevealProps {
  newLevel: number | null;
  onClose: () => void;
}

export function LevelUpReveal({ newLevel, onClose }: LevelUpRevealProps) {
  // Auto-dismiss after 6s so the overlay never traps focus indefinitely.
  useEffect(() => {
    if (newLevel == null) return;
    const t = window.setTimeout(onClose, 6_000);
    return () => window.clearTimeout(t);
  }, [newLevel, onClose]);

  return (
    <AnimatePresence>
      {newLevel != null ? (
        <motion.div
          key="level-up"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Lên cấp mới"
        >
          <motion.div
            initial={{ scale: 0.6, y: 30 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 240, damping: 18 }}
            className="flex max-w-sm flex-col items-center gap-3 rounded-xl border border-border bg-card p-6 text-center shadow-2xl"
          >
            <motion.div
              animate={{ rotate: [0, 12, -12, 0] }}
              transition={{ repeat: 2, duration: 0.6 }}
            >
              <Sparkles className="h-10 w-10 text-amber-400" aria-hidden />
            </motion.div>
            <h2 className="text-xl font-bold">Lên cấp {newLevel}!</h2>
            <p className="text-sm font-medium">{getLevelInfo(newLevel).name}</p>
            <p className="text-xs text-muted-foreground">
              {getLevelInfo(newLevel).description}
            </p>
            <Button onClick={onClose} className="mt-2 w-full">
              Tuyệt!
            </Button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
