// Static icebreaker question bank — used while backend `icebreaker_questions`
// HTTP endpoint isn't wired yet. Each entry is L1 or L2 only.
// Keep aligned with schema.sql columns: question_text, question_vi, level_min, category.

export type IcebreakerCategory = "values" | "fun" | "goals" | "personality";

export interface IcebreakerQuestion {
  id: string;
  text: string;
  category: IcebreakerCategory;
  /** Minimum level this question becomes available at. */
  levelMin: 1 | 2;
}

export const ICEBREAKERS: IcebreakerQuestion[] = [
  { id: "ib_1", text: "Một thói quen nhỏ giúp bạn vui mỗi ngày là gì?", category: "fun", levelMin: 1 },
  { id: "ib_2", text: "Cuốn sách / bộ phim gần nhất khiến bạn nghĩ nhiều?", category: "personality", levelMin: 1 },
  { id: "ib_3", text: "Nếu có 1 ngày rảnh hoàn toàn, bạn sẽ làm gì?", category: "fun", levelMin: 1 },
  { id: "ib_4", text: "Giá trị nào bạn ưu tiên trong các mối quan hệ?", category: "values", levelMin: 1 },
  { id: "ib_5", text: "Một mục tiêu bạn đang theo đuổi trong năm nay?", category: "goals", levelMin: 1 },
  { id: "ib_6", text: "Bạn nạp năng lượng bằng cách nào sau một tuần mệt?", category: "personality", levelMin: 1 },
  { id: "ib_7", text: "Loại đồ ăn nào bạn không bao giờ chán?", category: "fun", levelMin: 1 },
  { id: "ib_8", text: "Một kỹ năng bạn muốn học trong 12 tháng tới?", category: "goals", levelMin: 2 },
  { id: "ib_9", text: "Một niềm tin bạn từng có nhưng đã thay đổi?", category: "values", levelMin: 2 },
  { id: "ib_10", text: "Nơi nào bạn nhất định muốn quay lại lần nữa?", category: "fun", levelMin: 2 },
  { id: "ib_11", text: "Khi tranh luận, bạn ưu tiên đúng hay hoà khí?", category: "personality", levelMin: 2 },
  { id: "ib_12", text: "Người truyền cảm hứng cho bạn nhiều nhất là ai? Vì sao?", category: "values", levelMin: 2 },
];

export function pickIcebreakers(level: number, count = 4): IcebreakerQuestion[] {
  const eligible = ICEBREAKERS.filter((q) => q.levelMin <= level);
  // Shuffle deterministically per call so the user can re-roll.
  const shuffled = [...eligible].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}
