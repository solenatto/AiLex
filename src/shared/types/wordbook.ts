export type MasteryLevel = 0 | 1 | 2 | 3 | 4;

export const MASTERY_LABELS: Record<MasteryLevel, string> = {
  0: "未学",
  1: "生疏",
  2: "熟悉",
  3: "掌握",
  4: "精通",
};

export const MASTERY_COLORS: Record<MasteryLevel, string> = {
  0: "bg-gray-400",
  1: "bg-red-400",
  2: "bg-yellow-400",
  3: "bg-blue-400",
  4: "bg-green-400",
};

// SM-2 Spaced Repetition quality rating (0-5)
export type Sm2Quality = 0 | 1 | 2 | 3 | 4 | 5;

export const SM2_QUALITY_LABELS: Record<Sm2Quality, string> = {
  0: "完全不会",
  1: "几乎不会",
  2: "勉强想起",
  3: "有点困难",
  4: "比较轻松",
  5: "完美掌握",
};

export type Sm2State = {
  interval: number; // days until next review
  repetitions: number; // consecutive successful reviews
  efactor: number; // ease factor (default 2.5)
  dueDate: string; // ISO date string
};

export const defaultSm2State = (): Sm2State => ({
  interval: 0,
  repetitions: 0,
  efactor: 2.5,
  dueDate: new Date().toISOString(),
});

/**
 * SM-2 algorithm:
 * - quality 0-2: failed, reset repetitions to 0, interval = 1
 * - quality 3-5: success
 *   - reps=0: interval = 1
 *   - reps=1: interval = 6
 *   - reps>=2: interval = round(prevInterval * efactor)
 * - efactor = max(1.3, ef + (0.1 - (5-q)*(0.08+(5-q)*0.02)))
 */
export function sm2Review(state: Sm2State, quality: Sm2Quality): Sm2State {
  let { interval, repetitions, efactor } = state;

  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * efactor);
    }
    repetitions++;
  }

  const q = quality;
  efactor = Math.max(
    1.3,
    efactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  );

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + interval);

  return { interval, repetitions, efactor, dueDate: dueDate.toISOString() };
}

export function isDue(state: Sm2State): boolean {
  return new Date(state.dueDate) <= new Date();
}

export type WordbookEntry = {
  word: string;
  tags: string[];
  note: string;
  mastery: MasteryLevel; // kept for backward compat
  addedAt: string;
  reviewCount: number;
  lastReviewedAt: string | null;
  sm2: Sm2State; // new spaced repetition state
};

export type WordbookFilter = {
  tag: string | null;
  search: string;
  mastery: MasteryLevel | null;
};

export type ImportRow = {
  word: string;
  tags?: string;
  note?: string;
};
