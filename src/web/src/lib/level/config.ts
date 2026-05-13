// Level configuration mirrors backend `level_config` rows from schema.sql.
// Keep values in sync with `database/init/01_schema.sql`.

export interface LevelInfo {
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  /** Minimum days at this level before vote-up is allowed. */
  minDays: number;
  features: { key: string; label: string; available: boolean }[];
  /** Short Vietnamese tooltip explaining what's unlocked. */
  description: string;
}

export const LEVEL_CONFIG: Record<number, LevelInfo> = {
  1: {
    level: 1,
    name: "First Spark",
    minDays: 7,
    description: "Chỉ chat văn bản và icebreaker. Chưa mở voice.",
    features: [
      { key: "text_chat", label: "Trò chuyện văn bản", available: true },
      { key: "icebreakers", label: "Icebreaker", available: true },
      { key: "voice_note", label: "Voice note", available: false },
      { key: "voice_call", label: "Cuộc gọi giọng nói", available: false },
    ],
  },
  2: {
    level: 2,
    name: "Getting Closer",
    minDays: 7,
    description: "Mở thêm voice note (giọng nói được biến đổi).",
    features: [
      { key: "text_chat", label: "Trò chuyện văn bản", available: true },
      { key: "icebreakers", label: "Icebreaker", available: true },
      { key: "voice_note", label: "Voice note", available: true },
      { key: "voice_call", label: "Cuộc gọi giọng nói", available: false },
    ],
  },
  3: {
    level: 3,
    name: "Real Talk",
    minDays: 14,
    description: "Mở cuộc gọi giọng nói (vẫn ẩn danh).",
    features: [
      { key: "text_chat", label: "Trò chuyện văn bản", available: true },
      { key: "voice_note", label: "Voice note", available: true },
      { key: "voice_call", label: "Cuộc gọi giọng nói", available: true },
    ],
  },
  4: {
    level: 4,
    name: "Trust Building",
    minDays: 21,
    description: "Bài tập xây dựng niềm tin và mở thêm media.",
    features: [
      { key: "text_chat", label: "Trò chuyện văn bản", available: true },
      { key: "voice_note", label: "Voice note", available: true },
      { key: "voice_call", label: "Cuộc gọi giọng nói", available: true },
    ],
  },
  5: {
    level: 5,
    name: "Reveal & Date",
    minDays: 0,
    description: "Mức cao nhất — mở reveal danh tính nếu cả hai đồng ý.",
    features: [
      { key: "text_chat", label: "Trò chuyện văn bản", available: true },
      { key: "voice_note", label: "Voice note", available: true },
      { key: "voice_call", label: "Cuộc gọi giọng nói", available: true },
      { key: "reveal", label: "Reveal danh tính", available: true },
    ],
  },
};

export interface LevelProgress {
  level: number;
  daysElapsed: number;
  daysRequired: number;
  /** 0..100 */
  percent: number;
  isEligible: boolean;
  /** ISO timestamp at which the room becomes eligible to vote-up. */
  eligibleAt: string;
}

const DAY_MS = 86_400_000;

export function computeLevelProgress(
  level: number,
  levelStartedAt: string,
  levelEligibleAt: string,
  now: number = Date.now(),
): LevelProgress {
  const start = new Date(levelStartedAt).getTime();
  const eligible = new Date(levelEligibleAt).getTime();
  const totalMs = Math.max(1, eligible - start);
  const elapsedMs = Math.max(0, now - start);
  const percent = Math.min(100, Math.round((elapsedMs / totalMs) * 100));
  const daysElapsed = Math.floor(elapsedMs / DAY_MS);
  const daysRequired = Math.max(0, Math.round(totalMs / DAY_MS));
  return {
    level,
    daysElapsed,
    daysRequired,
    percent,
    isEligible: now >= eligible,
    eligibleAt: levelEligibleAt,
  };
}

export function getLevelInfo(level: number): LevelInfo {
  return LEVEL_CONFIG[level] ?? LEVEL_CONFIG[1]!;
}
