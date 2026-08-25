import { useEffect, useState } from "react";
import { useMediaQuery } from "../hooks/use-media-query";

export const GRADING_PHASE_KEYS = ["reading", "taskResponse", "grammarLexis", "finalizing"] as const;
export const REWRITE_PHASE_KEYS = ["analyzing", "upgrading", "writing", "finalizing"] as const;

export const DEFAULT_GRADING_OVERDUE_MS = 45_000;
export const DEFAULT_REWRITE_OVERDUE_MS = 75_000;
export const REDUCED_MOTION_TICK_MS = 500;
export const DEFAULT_PROGRESS_TICK_MS = 250;

export type UseGradingProgressPhasesOptions = {
  startedAt: number;
  phaseKeys: readonly string[];
  overdueAfterMs?: number;
};

export type GradingProgressSnapshot = {
  progress: number;
  currentPhase: string;
  phaseIndex: number;
  isOverdue: boolean;
};

export type GradingProgressPhases = GradingProgressSnapshot & {
  prefersReducedMotion: boolean;
};

export function computeGradingProgress(elapsedSeconds: number): number {
  return 92 * (1 - Math.exp(-Math.max(0, elapsedSeconds) / 12));
}

export function computePhaseIndex(elapsedSeconds: number, phaseCount: number): number {
  if (phaseCount <= 0) return 0;
  return Math.min(phaseCount - 1, Math.floor(Math.max(0, elapsedSeconds) / 7));
}

export function computeIsOverdue(elapsedMs: number, overdueAfterMs: number): boolean {
  return elapsedMs > overdueAfterMs;
}

export function getProgressTickMs(prefersReducedMotion: boolean): number {
  return prefersReducedMotion ? REDUCED_MOTION_TICK_MS : DEFAULT_PROGRESS_TICK_MS;
}

export function snapshotGradingProgressPhases(
  startedAt: number,
  phaseKeys: readonly string[],
  overdueAfterMs: number,
  now: number,
): GradingProgressSnapshot {
  const elapsedMs = Math.max(0, now - startedAt);
  const elapsedSeconds = elapsedMs / 1000;
  const phaseIndex = computePhaseIndex(elapsedSeconds, phaseKeys.length);
  return {
    progress: computeGradingProgress(elapsedSeconds),
    currentPhase: phaseKeys[phaseIndex] ?? "",
    phaseIndex,
    isOverdue: computeIsOverdue(elapsedMs, overdueAfterMs),
  };
}

export function useGradingProgressPhases({
  startedAt,
  phaseKeys,
  overdueAfterMs = DEFAULT_GRADING_OVERDUE_MS,
}: UseGradingProgressPhasesOptions): GradingProgressPhases {
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tickMs = getProgressTickMs(prefersReducedMotion);
    const id = window.setInterval(() => setNow(Date.now()), tickMs);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion]);

  return {
    ...snapshotGradingProgressPhases(startedAt, phaseKeys, overdueAfterMs, now),
    prefersReducedMotion,
  };
}
