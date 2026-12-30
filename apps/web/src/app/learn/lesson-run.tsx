import { createContext, useCallback, useContext } from "react";
import type { LearnLessonId, LearnModuleState } from "@writebuddy/contracts";
import type { LessonSession } from "./lesson-session";

/** What the steps of a lesson share. */
export interface LessonRun {
  lessonId: LearnLessonId;
  module: LearnModuleState;
  session: LessonSession;
  /** The learner's sentence as it stands now, or null before they have written one. */
  sentence: string | null;
  record: (itemId: string, isRight: boolean) => void;
  setSentence: (sentence: string) => void;
  patchStep: (patch: object) => void;
  next: () => void;
}

const LessonRunContext = createContext<LessonRun | null>(null);

export const LessonRunProvider = LessonRunContext.Provider;

export function useLessonRun(): LessonRun {
  const run = useContext(LessonRunContext);
  if (!run) throw new Error("useLessonRun must be used inside a lesson");
  return run;
}

/** State of the current step that survives a reload. */
export function useStepState<T extends object>(initial: T): [T, (patch: Partial<T>) => void] {
  const { session, patchStep } = useLessonRun();
  const patch = useCallback((next: Partial<T>) => patchStep(next), [patchStep]);
  return [{ ...initial, ...session.steps[session.stepIndex] }, patch];
}
