import type { TFunction } from "i18next";
import type { WritingStreakResponse } from "@writebuddy/contracts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days left in the week, today included, so 1 is Sunday. */
export function getStreakDaysLeft(weekEndsAt: string, now: number): number {
  return Math.max(1, Math.ceil((Date.parse(weekEndsAt) - now) / DAY_MS));
}

type StreakT = TFunction<"streak">;

/** How the current run compares with the longest one. */
export function getRecordLine(t: StreakT, { currentWeeks, longestWeeks }: WritingStreakResponse): string {
  if (longestWeeks === 1) return t("record.keepGoing");
  if (currentWeeks >= longestWeeks) return t("record.longest");
  if (longestWeeks - currentWeeks === 1) return t("record.oneMore", { count: longestWeeks });
  return t("record.best", { count: longestWeeks });
}

/** Headline and explanation of the streak card. */
export function getStreakCardCopy(t: StreakT, streak: WritingStreakResponse, daysLeft: number) {
  if (streak.isThisWeekDone) return { title: t("kept.title"), description: getRecordLine(t, streak) };
  if (streak.longestWeeks === 0) return { title: t("first.title"), description: t("first.description") };
  if (streak.currentWeeks === 0) {
    return {
      title: t("lost.title"),
      description: [
        t("lost.previous", { count: streak.previousWeeks }),
        t("lost.record", { count: streak.longestWeeks }),
      ].join(" "),
    };
  }
  return daysLeft === 1
    ? { title: t("open.lastDay", { count: streak.currentWeeks }), description: t("open.timeLeftToday") }
    : { title: t("open.title"), description: t("open.timeLeft", { count: daysLeft }) };
}

/** What the screen says right after an essay has kept the week. */
export function getCelebrationCopy(t: StreakT, streak: WritingStreakResponse) {
  if (streak.currentWeeks === 1) {
    return streak.isRecord
      ? { title: t("celebration.first"), description: t("record.keepGoing") }
      : { title: t("celebration.again"), description: t("celebration.againDescription") };
  }
  return {
    title: t("unit", { count: streak.currentWeeks }),
    description: streak.isRecord ? t("record.new") : getRecordLine(t, streak),
  };
}
