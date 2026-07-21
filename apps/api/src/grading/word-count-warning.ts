export type WordCountWarning = {
  status: 'under' | 'over';
  min: number;
  max?: number;
  count: number;
  messageVi: string;
};

export const WORD_COUNT_THRESHOLDS = {
  task1: { min: 150, max: 220 },
  task2: { min: 250, max: 340 },
} as const;

export type WordCountTask = keyof typeof WORD_COUNT_THRESHOLDS;

export function buildWordCountWarning(
  task: WordCountTask,
  wordCount: number,
): WordCountWarning | undefined {
  const { min, max } = WORD_COUNT_THRESHOLDS[task];

  if (wordCount < min) {
    return {
      status: 'under',
      min,
      count: wordCount,
      messageVi: `Bài viết chỉ có ${wordCount} từ, thấp hơn mức tối thiểu ${min} từ của ${task === 'task1' ? 'Task 1' : 'Task 2'}.`,
    };
  }

  if (wordCount > max) {
    return {
      status: 'over',
      min,
      max,
      count: wordCount,
      messageVi: `Bài viết có ${wordCount} từ, dài hơn mức khuyến nghị khoảng ${max} từ cho ${task === 'task1' ? 'Task 1' : 'Task 2'}.`,
    };
  }

  return undefined;
}

/** Keep only a strengthsSummary that already satisfies 5–7 non-empty strings. */
export function sanitizeStrengthsSummary(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  if (value.length < 5 || value.length > 7) return undefined;
  if (!value.every((item) => typeof item === 'string' && item.trim().length > 0)) {
    return undefined;
  }
  return value.map((item) => (item as string).trim());
}
