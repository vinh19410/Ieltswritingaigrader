import type { WritingStreakResponse } from '@writebuddy/contracts';
import { WORD_COUNT_THRESHOLDS } from '../grading/word-count-warning.js';

const DAY_SECONDS = 24 * 60 * 60;
const VIETNAM_OFFSET_SECONDS = 7 * 60 * 60;
/** 1970-01-01 was a Thursday, three days after its Monday. */
const EPOCH_AFTER_MONDAY_SECONDS = 3 * DAY_SECONDS;

/** An essay has to reach the IELTS minimum length to keep a week. */
export const STREAK_MIN_WORDS = {
  task1: WORD_COUNT_THRESHOLDS.task1.min,
  task2: WORD_COUNT_THRESHOLDS.task2.min,
};

export const STREAK_WEEK_SECONDS = 7 * DAY_SECONDS;
/** Added to a Unix time so that dividing by a week changes on Monday 00:00 Vietnam time. */
export const STREAK_WEEK_SHIFT_SECONDS = VIETNAM_OFFSET_SECONDS + EPOCH_AFTER_MONDAY_SECONDS;
/** How many weeks the learner sees, this week included. */
export const STREAK_RECENT_WEEKS = 8;

/** Number of the Vietnam week a moment falls in. Consecutive weeks have consecutive numbers. */
export function getStreakWeek(at: Date): number {
  return Math.floor((at.getTime() / 1000 + STREAK_WEEK_SHIFT_SECONDS) / STREAK_WEEK_SECONDS);
}

export interface KeptWeek {
  week: number;
  /** The first valid essay of that week. */
  submissionId: string;
}

export function buildWritingStreak(keptWeeks: readonly KeptWeek[], now: Date): WritingStreakResponse {
  const thisWeek = getStreakWeek(now);
  const kept = new Map(
    keptWeeks.filter(({ week }) => week <= thisWeek).map(({ week, submissionId }) => [week, submissionId]),
  );
  const runEndingAt = (week: number) => {
    let length = 0;
    while (kept.has(week - length)) length += 1;
    return length;
  };

  const isThisWeekDone = kept.has(thisWeek);
  const lastWeekOfCurrentRun = isThisWeekDone ? thisWeek : thisWeek - 1;
  const currentWeeks = runEndingAt(lastWeekOfCurrentRun);
  // Measured only at the end of each run, so a long history stays cheap.
  const lastWeeksOfRuns = [...kept.keys()].filter((week) => !kept.has(week + 1));
  const earlierRuns = lastWeeksOfRuns.filter((week) => week !== lastWeekOfCurrentRun).map(runEndingAt);

  return {
    currentWeeks,
    longestWeeks: Math.max(currentWeeks, ...earlierRuns),
    previousWeeks: currentWeeks === 0 && kept.size > 0 ? runEndingAt(Math.max(...lastWeeksOfRuns)) : 0,
    isRecord: currentWeeks > Math.max(0, ...earlierRuns),
    isThisWeekDone,
    thisWeekSubmissionId: kept.get(thisWeek) ?? null,
    weekEndsAt: new Date(((thisWeek + 1) * STREAK_WEEK_SECONDS - STREAK_WEEK_SHIFT_SECONDS) * 1000).toISOString(),
    minWords: STREAK_MIN_WORDS,
    recentWeeks: Array.from({ length: STREAK_RECENT_WEEKS }, (_, index) => {
      const week = thisWeek - (STREAK_RECENT_WEEKS - 1) + index;
      const monday = new Date((week * STREAK_WEEK_SECONDS - EPOCH_AFTER_MONDAY_SECONDS) * 1000);
      return { startDate: monday.toISOString().slice(0, 10), isDone: kept.has(week) };
    }),
  };
}
