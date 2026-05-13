// Voice note bubble inside chat. PHASE-15 stub: backend chưa lưu URL audio,
// nên hiển thị placeholder "Voice note (Xs)" + nhãn pending. Khi BE thêm
// `audio_url` vào `MessageEntity`, render `<audio controls src={...}>`.
"use client";

import { Volume2 } from "lucide-react";

import { formatDuration } from "@/lib/voice";

interface VoiceNoteBubbleProps {
  durationMs?: number;
  audioUrl?: string;
}

export function VoiceNoteBubble({ durationMs, audioUrl }: VoiceNoteBubbleProps) {
  return (
    <div className="flex items-center gap-2">
      <Volume2 className="h-4 w-4" aria-hidden />
      {audioUrl ? (
        <audio controls src={audioUrl} className="h-8" aria-label="Voice note" />
      ) : (
        <span className="text-xs">
          Voice note{typeof durationMs === "number" ? ` · ${formatDuration(durationMs)}` : ""}
        </span>
      )}
    </div>
  );
}
