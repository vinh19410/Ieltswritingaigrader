import { z } from 'zod';

/** Weeks run Monday 00:00 to Sunday 24:00, Vietnam time. A week is kept by one valid essay. */
export const writingStreakResponseSchema = z.object({
  /** Kept weeks in a row. A week still open does not break the run, and counts once it is kept. */
  currentWeeks: z.number().int().nonnegative(),
  /** The longest run ever, the current one included. */
  longestWeeks: z.number().int().nonnegative(),
  /** Length of the last run that broke, or 0 while a run is going or when there was none. */
  previousWeeks: z.number().int().nonnegative(),
  /** Whether the current run is longer than every run before it. */
  isRecord: z.boolean(),
  isThisWeekDone: z.boolean(),
  /** The first essay that kept this week, so the page showing its result can celebrate. */
  thisWeekSubmissionId: z.string().nullable(),
  /** When this week closes: the next Monday 00:00 Vietnam time, as a UTC timestamp. */
  weekEndsAt: z.string(),
  /** The fewest words an essay needs to keep a week. */
  minWords: z.object({ task1: z.number().int(), task2: z.number().int() }),
  /** Oldest first; the last one is this week. */
  recentWeeks: z.array(z.object({
    /** The Monday the week starts on, as YYYY-MM-DD. */
    startDate: z.string(),
    isDone: z.boolean(),
  })),
});

export type WritingStreakResponse = z.infer<typeof writingStreakResponseSchema>;
