import { create } from "zustand";
import type {
  EssaySubmission,
  FileGradingResponse,
  FullTestTaskResult,
  GradingResponse,
  NoResponseGradingResult,
} from "@writebuddy/contracts";
import type { WritingQuestion } from "./components/writing-questions";
import type { QuotaInfo } from "./api-client";
import type { EssaySection } from "./components/essay-submission/structured-essay-form";

export type EssaySubmissionPayload = EssaySubmission;
export type AnyGradingResponse = GradingResponse | FileGradingResponse;
export type GradingResult = Omit<GradingResponse, "essay">;
export type FullTestNoResponseDisplayResult = Omit<NoResponseGradingResult, "essay">;
export type FullTestDisplayResult = GradingResult | FullTestNoResponseDisplayResult;
export type FullTestTask = "task1" | "task2";
export type QuestionSummary = {
  task: WritingQuestion["task"];
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
};

export const FULL_TEST_TIMER_STORAGE_KEY = "wb_full_test_start";
const FULL_TEST_SESSION_STORAGE_KEY = "wb_full_test_session";
const FULL_TEST_DISCARD_STORAGE_KEY = "wb_full_test_discard";

type PersistedFullTestSession = {
  task1Question: WritingQuestion;
  task2Question: WritingQuestion;
  task1Result?: FullTestDisplayResult | null;
  task2Result?: FullTestDisplayResult | null;
  task2Error?: string | null;
  task1EssayContent?: string | null;
  task2EssayContent?: string | null;
  fullTestViolationCount?: number;
  fullTestSessionId?: string | null;
  /**
   * Says which test this is: the separate timer entry may belong to a newer one.
   * `null` when unknown; missing in sessions saved before this field existed.
   */
  fullTestTimerStartedAt?: number | null;
};

type AppFlowState = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  resultQuestionSummary: QuestionSummary | null;
  quotaInfo: QuotaInfo | null;
  revisionEssayContent: string | null;
  revisionEssaySections: EssaySection[] | null;
  previousGradingResult: GradingResult | null;
  task1Question: WritingQuestion | null;
  task2Question: WritingQuestion | null;
  task1Result: FullTestDisplayResult | null;
  task2Result: FullTestDisplayResult | null;
  task2Error: string | null;
  task1EssayContent: string | null;
  task2EssayContent: string | null;
  fullTestViolationCount: number;
  fullTestSessionId: string | null;
  elapsedSeconds: number;
  fullTestTimerStartedAt: number | null;
  setSelectedQuestion: (question: WritingQuestion) => void;
  setSelectedQuestionForRevision: (question: WritingQuestion) => void;
  setGradingResult: (result: AnyGradingResponse, isRevision?: boolean) => void;
  setRevisionContent: (content: string, sections?: EssaySection[] | null) => void;
  setQuotaInfo: (quota: QuotaInfo | null) => void;
  setFullTestQuestions: (task1Question: WritingQuestion, task2Question: WritingQuestion) => void;
  setFullTestResult: (task: FullTestTask, result: FullTestTaskResult) => void;
  setFullTestTask2Error: (error: string | null) => void;
  setFullTestLiveEssay: (task: FullTestTask, content: string) => void;
  setFullTestViolationCount: (count: number) => void;
  setFullTestElapsedSeconds: (seconds: number) => void;
  setFullTestSessionId: (sessionId: string | null) => void;
  clearGradingResult: () => void;
  resetFlow: () => void;
  resetFullTest: () => void;
};

function toDisplayGradingResult({ essay: _essay, ...result }: AnyGradingResponse): GradingResult {
  return result;
}

function toDisplayFullTestResult({ essay: _essay, ...result }: FullTestTaskResult): FullTestDisplayResult {
  return result as FullTestDisplayResult;
}

function toQuestionSummary(result: AnyGradingResponse, selectedQuestion: WritingQuestion | null): QuestionSummary {
  const useSelected =
    selectedQuestion &&
    (result.essay.questionId === selectedQuestion.id || selectedQuestion.id === "custom");

  if (useSelected) {
    return {
      task: selectedQuestion.task,
      type: selectedQuestion.type,
      title: selectedQuestion.title,
      prompt: selectedQuestion.prompt,
      ...(selectedQuestion.imageUrl ? { imageUrl: selectedQuestion.imageUrl } : {}),
    };
  }

  return {
    task: result.essay.task,
    type: result.essay.type,
    title: result.essay.questionId ? "Question" : "Custom",
    prompt: result.essay.question,
  };
}

function persistFullTestTimerStartedAt(startedAt: number | null): void {
  if (typeof window === "undefined") return;
  if (startedAt === null) {
    window.localStorage.removeItem(FULL_TEST_TIMER_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(FULL_TEST_TIMER_STORAGE_KEY, String(startedAt));
}

function readFullTestTimerStartedAt(): number | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(FULL_TEST_TIMER_STORAGE_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function persistFullTestSession(session: PersistedFullTestSession | null): void {
  if (typeof window === "undefined") return;
  if (session === null) {
    window.localStorage.removeItem(FULL_TEST_SESSION_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(FULL_TEST_SESSION_STORAGE_KEY, JSON.stringify(session));
}

function readPersistedFullTestResult(value: unknown): FullTestDisplayResult | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as { overallBand?: unknown; status?: unknown };
  if (candidate.status === "no_response") return value as FullTestDisplayResult;
  return typeof candidate.overallBand === "number" ? value as GradingResult : null;
}

function normalizeViolationCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function persistFullTestSnapshot(snapshot: {
  task1Question: WritingQuestion | null;
  task2Question: WritingQuestion | null;
  task1Result: FullTestDisplayResult | null;
  task2Result: FullTestDisplayResult | null;
  task2Error: string | null;
  task1EssayContent: string | null;
  task2EssayContent: string | null;
  fullTestViolationCount: number;
  fullTestSessionId?: string | null;
  fullTestTimerStartedAt: number | null;
}): void {
  if (!snapshot.task1Question || !snapshot.task2Question) return;

  persistFullTestSession({
    task1Question: snapshot.task1Question,
    task2Question: snapshot.task2Question,
    task1Result: snapshot.task1Result,
    task2Result: snapshot.task2Result,
    task2Error: snapshot.task2Error,
    task1EssayContent: snapshot.task1EssayContent,
    task2EssayContent: snapshot.task2EssayContent,
    fullTestViolationCount: snapshot.fullTestViolationCount,
    fullTestSessionId: snapshot.fullTestSessionId ?? null,
    fullTestTimerStartedAt: snapshot.fullTestTimerStartedAt,
  });
}

function readFullTestSession(): PersistedFullTestSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(FULL_TEST_SESSION_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedFullTestSession>;
    return parsed.task1Question && parsed.task2Question
      ? {
          task1Question: parsed.task1Question,
          task2Question: parsed.task2Question,
          task1Result: readPersistedFullTestResult(parsed.task1Result),
          task2Result: readPersistedFullTestResult(parsed.task2Result),
          task2Error: typeof parsed.task2Error === "string" ? parsed.task2Error : null,
          task1EssayContent: typeof parsed.task1EssayContent === "string" ? parsed.task1EssayContent : null,
          task2EssayContent: typeof parsed.task2EssayContent === "string" ? parsed.task2EssayContent : null,
          fullTestViolationCount: normalizeViolationCount(parsed.fullTestViolationCount),
          fullTestSessionId: typeof parsed.fullTestSessionId === "string" ? parsed.fullTestSessionId : null,
          fullTestTimerStartedAt:
            parsed.fullTestTimerStartedAt === undefined || Number.isFinite(parsed.fullTestTimerStartedAt)
              ? parsed.fullTestTimerStartedAt
              : null,
        }
      : null;
  } catch {
    return null;
  }
}

const NO_FULL_TEST = {
  task1Question: null,
  task2Question: null,
  task1Result: null,
  task2Result: null,
  task2Error: null,
  task1EssayContent: null,
  task2EssayContent: null,
  fullTestViolationCount: 0,
  fullTestSessionId: null,
  elapsedSeconds: 0,
  fullTestTimerStartedAt: null,
} satisfies Partial<AppFlowState>;

const persistedFullTestSession = readFullTestSession();

export const useAppFlowStore = create<AppFlowState>((set) => ({
  selectedQuestion: null,
  gradingResult: null,
  resultQuestionSummary: null,
  quotaInfo: null,
  revisionEssayContent: null,
  revisionEssaySections: null,
  previousGradingResult: null,
  task1Question: persistedFullTestSession?.task1Question ?? null,
  task2Question: persistedFullTestSession?.task2Question ?? null,
  task1Result: persistedFullTestSession?.task1Result ?? null,
  task2Result: persistedFullTestSession?.task2Result ?? null,
  task2Error: persistedFullTestSession?.task2Error ?? null,
  task1EssayContent: persistedFullTestSession?.task1EssayContent ?? null,
  task2EssayContent: persistedFullTestSession?.task2EssayContent ?? null,
  fullTestViolationCount: persistedFullTestSession?.fullTestViolationCount ?? 0,
  fullTestSessionId: persistedFullTestSession?.fullTestSessionId ?? null,
  elapsedSeconds: 0,
  fullTestTimerStartedAt: persistedFullTestSession?.fullTestTimerStartedAt ?? readFullTestTimerStartedAt(),
  setSelectedQuestion: (question) => set({
    selectedQuestion: question,
    gradingResult: null,
    resultQuestionSummary: null,
    previousGradingResult: null,
    revisionEssayContent: null,
    revisionEssaySections: null,
  }),
  setSelectedQuestionForRevision: (question) => set({ selectedQuestion: question }),
  setGradingResult: (result, isRevision = false) => set((state) => ({
    previousGradingResult: isRevision ? state.gradingResult : null,
    gradingResult: toDisplayGradingResult(result),
    resultQuestionSummary: toQuestionSummary(result, state.selectedQuestion),
  })),
  setRevisionContent: (content, sections = null) => set({ revisionEssayContent: content, revisionEssaySections: sections }),
  setQuotaInfo: (quota) => set({ quotaInfo: quota }),
  setFullTestQuestions: (task1Question, task2Question) => {
    const startedAt = Date.now();
    persistFullTestTimerStartedAt(startedAt);
    persistFullTestSession({
      task1Question,
      task2Question,
      task1Result: null,
      task2Result: null,
      task2Error: null,
      task1EssayContent: null,
      task2EssayContent: null,
      fullTestViolationCount: 0,
      fullTestSessionId: null,
      fullTestTimerStartedAt: startedAt,
    });
    set({
      task1Question,
      task2Question,
      task1Result: null,
      task2Result: null,
      task2Error: null,
      task1EssayContent: null,
      task2EssayContent: null,
      fullTestViolationCount: 0,
      fullTestSessionId: null,
      elapsedSeconds: 0,
      fullTestTimerStartedAt: startedAt,
    });
  },
  setFullTestResult: (task, result) => set((state) => {
    const displayResult = toDisplayFullTestResult(result);
    const essayContent = result.essay.content;

    if (task === "task1") {
      persistFullTestSnapshot({
        task1Question: state.task1Question,
        task2Question: state.task2Question,
        task1Result: displayResult,
        task2Result: state.task2Result,
        task2Error: state.task2Error,
        task1EssayContent: essayContent,
        task2EssayContent: state.task2EssayContent,
        fullTestViolationCount: state.fullTestViolationCount,
        fullTestSessionId: state.fullTestSessionId,
        fullTestTimerStartedAt: state.fullTestTimerStartedAt,
      });
      return { task1Result: displayResult, task1EssayContent: essayContent };
    }

    persistFullTestSnapshot({
      task1Question: state.task1Question,
      task2Question: state.task2Question,
      task1Result: state.task1Result,
      task2Result: displayResult,
      task2Error: null,
      task1EssayContent: state.task1EssayContent,
      task2EssayContent: essayContent,
      fullTestViolationCount: state.fullTestViolationCount,
      fullTestSessionId: state.fullTestSessionId,
      fullTestTimerStartedAt: state.fullTestTimerStartedAt,
    });
    return { task2Result: displayResult, task2Error: null, task2EssayContent: essayContent };
  }),
  setFullTestTask2Error: (error) => set((state) => {
    persistFullTestSnapshot({
      task1Question: state.task1Question,
      task2Question: state.task2Question,
      task1Result: state.task1Result,
      task2Result: state.task2Result,
      task2Error: error,
      task1EssayContent: state.task1EssayContent,
      task2EssayContent: state.task2EssayContent,
      fullTestViolationCount: state.fullTestViolationCount,
      fullTestSessionId: state.fullTestSessionId,
      fullTestTimerStartedAt: state.fullTestTimerStartedAt,
    });

    return { task2Error: error };
  }),
  setFullTestLiveEssay: (task, content) => set((state) => {
    const task1EssayContent = task === "task1" ? content : state.task1EssayContent;
    const task2EssayContent = task === "task2" ? content : state.task2EssayContent;
    persistFullTestSnapshot({
      task1Question: state.task1Question,
      task2Question: state.task2Question,
      task1Result: state.task1Result,
      task2Result: state.task2Result,
      task2Error: state.task2Error,
      task1EssayContent,
      task2EssayContent,
      fullTestViolationCount: state.fullTestViolationCount,
      fullTestSessionId: state.fullTestSessionId,
      fullTestTimerStartedAt: state.fullTestTimerStartedAt,
    });
    return { task1EssayContent, task2EssayContent };
  }),
  setFullTestViolationCount: (count) => set((state) => {
    const fullTestViolationCount = normalizeViolationCount(count);
    persistFullTestSnapshot({
      task1Question: state.task1Question,
      task2Question: state.task2Question,
      task1Result: state.task1Result,
      task2Result: state.task2Result,
      task2Error: state.task2Error,
      task1EssayContent: state.task1EssayContent,
      task2EssayContent: state.task2EssayContent,
      fullTestViolationCount,
      fullTestSessionId: state.fullTestSessionId,
      fullTestTimerStartedAt: state.fullTestTimerStartedAt,
    });
    return { fullTestViolationCount };
  }),
  setFullTestElapsedSeconds: (seconds) => set({ elapsedSeconds: seconds }),
  setFullTestSessionId: (sessionId) => set((state) => {
    persistFullTestSnapshot({
      task1Question: state.task1Question,
      task2Question: state.task2Question,
      task1Result: state.task1Result,
      task2Result: state.task2Result,
      task2Error: state.task2Error,
      task1EssayContent: state.task1EssayContent,
      task2EssayContent: state.task2EssayContent,
      fullTestViolationCount: state.fullTestViolationCount,
      fullTestSessionId: sessionId,
      fullTestTimerStartedAt: state.fullTestTimerStartedAt,
    });
    return { fullTestSessionId: sessionId };
  }),
  clearGradingResult: () => set({ gradingResult: null, resultQuestionSummary: null }),
  resetFlow: () => set({
    selectedQuestion: null,
    gradingResult: null,
    resultQuestionSummary: null,
    quotaInfo: null,
    revisionEssayContent: null,
    revisionEssaySections: null,
    previousGradingResult: null,
  }),
  resetFullTest: () => {
    persistFullTestTimerStartedAt(null);
    persistFullTestSession(null);
    set(NO_FULL_TEST);
  },
}));

/**
 * Remembers which Full Test is open now. The returned function says whether it
 * still is: grading takes minutes, and by then the learner may have signed out or
 * opened another test, which a late answer must not touch.
 */
export function trackOpenFullTest(): () => boolean {
  const opened = useAppFlowStore.getState();
  return () => {
    const current = useAppFlowStore.getState();
    // The start time tells apart two tests that use the same questions.
    return current.task1Question === opened.task1Question
      && current.task2Question === opened.task2Question
      && current.fullTestTimerStartedAt === opened.fullTestTimerStartedAt;
  };
}

let signOutCount = 0;

/** The returned function says whether the user has signed out since, in this tab or another. */
export function trackSignOut(): () => boolean {
  const countAtStart = signOutCount;
  return () => signOutCount !== countAtStart;
}

/** The single essay lives in memory only, so whatever a tab holds is of the user who left. */
function forgetSingleEssay(): void {
  signOutCount += 1;
  useAppFlowStore.getState().resetFlow();
}

/** A tab still on an older version sends "1" instead of the time: take the sign-out as just now. */
function parseSignOutTime(signal: string): number {
  const time = Number(signal);
  return Number.isFinite(time) && time > 1 ? time : Date.now();
}

/**
 * Forgets every Full Test started up to `signedOutAt`. A frozen tab hears about a
 * sign-out only when it wakes up, and by then the saved test may be the next user's.
 * A test without a start time cannot be told apart, so it goes too.
 */
function discardFullTestsStartedBy(signedOutAt: number): void {
  const isOver = (startedAt: number | null | undefined) => startedAt == null || startedAt <= signedOutAt;

  // Read both before removing either: an older session has its start time in the timer entry only.
  const timerStartedAt = readFullTestTimerStartedAt();
  const session = readFullTestSession() ?? { fullTestTimerStartedAt: null };
  const { fullTestTimerStartedAt: sessionStartedAt = timerStartedAt } = session;

  if (isOver(useAppFlowStore.getState().fullTestTimerStartedAt)) useAppFlowStore.setState(NO_FULL_TEST);
  if (isOver(timerStartedAt)) persistFullTestTimerStartedAt(null);
  if (isOver(sessionStartedAt)) persistFullTestSession(null);
}

/**
 * Forgets the essays, their results and the Full Test in every open tab. Each tab
 * keeps its own copy, so clearing the storage is not enough: it would save the
 * Full Test again on the next keystroke.
 * Tabs may hold different tests of this user, so they are told the time, not one test.
 * Never throws, because the rest of the sign-out must still run.
 */
export function discardEssaysInAllTabs(): void {
  forgetSingleEssay();
  useAppFlowStore.setState(NO_FULL_TEST);
  try {
    persistFullTestTimerStartedAt(null);
    persistFullTestSession(null);
    // Other tabs get an event for the write, even though nothing stays stored.
    window.localStorage.setItem(FULL_TEST_DISCARD_STORAGE_KEY, String(Date.now()));
    window.localStorage.removeItem(FULL_TEST_DISCARD_STORAGE_KEY);
  } catch {
    // Storage is blocked or full: the other tabs cannot be told.
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== FULL_TEST_DISCARD_STORAGE_KEY || event.newValue === null) return;
    forgetSingleEssay();
    discardFullTestsStartedBy(parseSignOutTime(event.newValue));
  });
}
