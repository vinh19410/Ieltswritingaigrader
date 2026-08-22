import type { FeedbackContext, FeedbackScreen } from "@writebuddy/contracts";

export type FeedbackQuestionsTab = "custom" | "full-test";

export type BuildFeedbackContextInput = {
  pathname: string;
  questionsTab?: FeedbackQuestionsTab;
  locale: string;
  appVersion: string;
  /** True only when `gradingResult` is non-null on `/results`. */
  hasGradingResult: boolean;
  gradingSubmissionId?: string | null;
  selectedQuestionId?: string | null;
  fullTestSessionId?: string | null;
  task1QuestionId?: string | null;
  task2QuestionId?: string | null;
};

export function opaqueId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return undefined;
  return trimmed;
}

export function normalizePathname(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

export function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function resolveScreen(
  normalized: string,
  segments: string[],
  questionsTab?: FeedbackQuestionsTab,
): FeedbackScreen {
  if (normalized === "/questions") {
    if (questionsTab === "custom") return "custom";
    if (questionsTab === "full-test") return "full_test_picker";
    return "questions";
  }
  if (normalized === "/results") return "results";
  if (normalized === "/full-test/results") return "full_test_results";
  if (segments[0] === "submit") return "submit";
  if (segments[0] === "submissions") return "submissions";
  return "other";
}

export function buildFeedbackContext(input: BuildFeedbackContextInput): FeedbackContext {
  const normalized = normalizePathname(input.pathname);
  const segments = normalized.split("/").filter(Boolean);
  const screen = resolveScreen(normalized, segments, input.questionsTab);

  const context: FeedbackContext = {
    path: normalized,
    locale: input.locale,
    appVersion: input.appVersion,
    screen,
  };

  if (screen === "custom") {
    const questionId = opaqueId("custom");
    if (questionId) context.questionId = questionId;
  } else if (screen === "submit" && segments.length === 2) {
    const decoded = safeDecode(segments[1]!);
    const questionId = opaqueId(decoded);
    if (questionId) context.questionId = questionId;
  } else if (screen === "submissions" && segments.length === 2) {
    const decoded = safeDecode(segments[1]!);
    const submissionId = opaqueId(decoded);
    if (submissionId) context.submissionId = submissionId;
  } else if (screen === "results" && input.hasGradingResult) {
    const questionId = opaqueId(input.selectedQuestionId);
    if (questionId) context.questionId = questionId;
    const submissionId = opaqueId(input.gradingSubmissionId);
    if (submissionId) context.submissionId = submissionId;
  } else if (screen === "full_test_results") {
    const task1QuestionId = opaqueId(input.task1QuestionId);
    const task2QuestionId = opaqueId(input.task2QuestionId);
    if (task1QuestionId && task2QuestionId) {
      const fullTestSessionId = opaqueId(input.fullTestSessionId);
      if (fullTestSessionId) context.fullTestSessionId = fullTestSessionId;
      context.task1QuestionId = task1QuestionId;
      context.task2QuestionId = task2QuestionId;
    }
  }

  return context;
}
