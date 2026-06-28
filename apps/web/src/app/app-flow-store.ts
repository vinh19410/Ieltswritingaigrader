import { create } from "zustand";
import type { EssaySubmission, GradingResponse } from "@writebuddy/contracts";
import type { WritingQuestion } from "./components/writing-questions";
import type { QuotaInfo } from "./api-client";
import type { EssaySection } from "./components/essay-submission/structured-essay-form";

export type EssaySubmissionPayload = EssaySubmission;
export type GradingResult = Omit<GradingResponse, "essay">;
export type FullTestTask = "task1" | "task2";

export const FULL_TEST_TIMER_STORAGE_KEY = "wb_full_test_start";
const FULL_TEST_SESSION_STORAGE_KEY = "wb_full_test_session";

type PersistedFullTestSession = {
  task1Question: WritingQuestion;
  task2Question: WritingQuestion;
};

type AppFlowState = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  quotaInfo: QuotaInfo | null;
  revisionEssayContent: string | null;
  revisionEssaySections: EssaySection[] | null;
  previousGradingResult: GradingResult | null;
  task1Question: WritingQuestion | null;
  task2Question: WritingQuestion | null;
  task1Result: GradingResult | null;
  task2Result: GradingResult | null;
  elapsedSeconds: number;
  fullTestTimerStartedAt: number | null;
  setSelectedQuestion: (question: WritingQuestion) => void;
  setGradingResult: (result: GradingResponse, isRevision?: boolean) => void;
  setRevisionContent: (content: string, sections: EssaySection[]) => void;
  setQuotaInfo: (quota: QuotaInfo | null) => void;
  setFullTestQuestions: (task1Question: WritingQuestion, task2Question: WritingQuestion) => void;
  setFullTestResult: (task: FullTestTask, result: GradingResponse) => void;
  setFullTestElapsedSeconds: (seconds: number) => void;
  clearGradingResult: () => void;
  resetFlow: () => void;
  resetFullTest: () => void;
};

function toDisplayGradingResult({ essay: _essay, ...result }: GradingResponse): GradingResult {
  return result;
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

function readFullTestSession(): PersistedFullTestSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(FULL_TEST_SESSION_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedFullTestSession>;
    return parsed.task1Question && parsed.task2Question
      ? { task1Question: parsed.task1Question, task2Question: parsed.task2Question }
      : null;
  } catch {
    return null;
  }
}

const persistedFullTestSession = readFullTestSession();

export const useAppFlowStore = create<AppFlowState>((set) => ({
  selectedQuestion: null,
  gradingResult: null,
  quotaInfo: null,
  revisionEssayContent: null,
  revisionEssaySections: null,
  previousGradingResult: null,
  task1Question: persistedFullTestSession?.task1Question ?? null,
  task2Question: persistedFullTestSession?.task2Question ?? null,
  task1Result: null,
  task2Result: null,
  elapsedSeconds: 0,
  fullTestTimerStartedAt: readFullTestTimerStartedAt(),
  setSelectedQuestion: (question) => set({
    selectedQuestion: question,
    gradingResult: null,
    previousGradingResult: null,
    revisionEssayContent: null,
    revisionEssaySections: null,
  }),
  setGradingResult: (result, isRevision = false) => set((state) => ({
    previousGradingResult: isRevision ? state.gradingResult : null,
    gradingResult: toDisplayGradingResult(result),
  })),
  setRevisionContent: (content, sections) => set({ revisionEssayContent: content, revisionEssaySections: sections }),
  setQuotaInfo: (quota) => set({ quotaInfo: quota }),
  setFullTestQuestions: (task1Question, task2Question) => {
    const startedAt = Date.now();
    persistFullTestTimerStartedAt(startedAt);
    persistFullTestSession({ task1Question, task2Question });
    set({
      task1Question,
      task2Question,
      task1Result: null,
      task2Result: null,
      elapsedSeconds: 0,
      fullTestTimerStartedAt: startedAt,
    });
  },
  setFullTestResult: (task, result) => set(
    task === "task1"
      ? { task1Result: toDisplayGradingResult(result) }
      : { task2Result: toDisplayGradingResult(result) }
  ),
  setFullTestElapsedSeconds: (seconds) => set({ elapsedSeconds: seconds }),
  clearGradingResult: () => set({ gradingResult: null }),
  resetFlow: () => set({
    selectedQuestion: null,
    gradingResult: null,
    quotaInfo: null,
    revisionEssayContent: null,
    revisionEssaySections: null,
    previousGradingResult: null,
  }),
  resetFullTest: () => {
    persistFullTestTimerStartedAt(null);
    persistFullTestSession(null);
    set({
      task1Question: null,
      task2Question: null,
      task1Result: null,
      task2Result: null,
      elapsedSeconds: 0,
      fullTestTimerStartedAt: null,
    });
  },
}));
