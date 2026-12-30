import type { LearnLessonId } from "@writebuddy/contracts";

/** A lesson in progress. It lives in this browser until the lesson is finished and saved. */
export interface LessonSession {
  stepIndex: number;
  /** The first answer to each question, or `true` for an old mistake that has been repaired. */
  answers: Record<string, boolean>;
  /** The learner's sentence as rewritten in this lesson. */
  sentence: string | null;
  /** What each step remembers, by its place in the lesson. */
  steps: Record<number, object>;
}

export const EMPTY_SESSION: LessonSession = { stepIndex: 0, answers: {}, sentence: null, steps: {} };

type SessionStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Change the version when a step starts to remember something else. */
/** Raise the version when a lesson gets other steps or question ids: the API refuses ids it does not know. */
const sessionKey = (userId: string, lessonId: LearnLessonId) => `wb-learn-lesson-v1:${userId}:${lessonId}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function loadLessonSession(
  storage: SessionStorage,
  userId: string,
  lessonId: LearnLessonId,
  stepCount: number,
): LessonSession {
  try {
    const saved: unknown = JSON.parse(storage.getItem(sessionKey(userId, lessonId)) ?? "null");
    if (!isRecord(saved) || !isRecord(saved.answers) || !isRecord(saved.steps)) return EMPTY_SESSION;
    const { stepIndex, sentence } = saved;
    if (!Number.isInteger(stepIndex) || (stepIndex as number) < 0 || (stepIndex as number) >= stepCount) {
      return EMPTY_SESSION;
    }
    return {
      stepIndex: stepIndex as number,
      answers: Object.fromEntries(Object.entries(saved.answers).map(([itemId, isRight]) => [itemId, isRight === true])),
      sentence: typeof sentence === "string" ? sentence : null,
      steps: Object.fromEntries(Object.entries(saved.steps).filter(([, step]) => isRecord(step))) as LessonSession["steps"],
    };
  } catch {
    return EMPTY_SESSION;
  }
}

export function saveLessonSession(
  storage: SessionStorage,
  userId: string,
  lessonId: LearnLessonId,
  session: LessonSession,
): void {
  try {
    storage.setItem(sessionKey(userId, lessonId), JSON.stringify(session));
  } catch {
    // Storage is full or blocked: the lesson still works, it only starts over after a reload.
  }
}

export function clearLessonSession(storage: SessionStorage, userId: string, lessonId: LearnLessonId): void {
  try {
    storage.removeItem(sessionKey(userId, lessonId));
  } catch {
    // Nothing was stored.
  }
}

/** Only the first answer counts, so that trying the options one by one earns nothing. */
export function recordAnswer(session: LessonSession, itemId: string, isRight: boolean): LessonSession {
  if (itemId in session.answers) return session;
  return { ...session, answers: { ...session.answers, [itemId]: isRight } };
}
