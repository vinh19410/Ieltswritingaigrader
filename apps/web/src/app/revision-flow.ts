import type { EssayType } from "@writebuddy/contracts";
import type { WritingQuestion, WritingTaskType } from "./components/writing-questions";

export type QuestionSelectionTab = WritingTaskType | "full-test" | "custom";

export type QuestionsSearch = {
  tab?: QuestionSelectionTab;
  revise?: true;
};

export type SubmitSearch = {
  revise: boolean;
  fullTestTask2Retry?: boolean;
};

export type RevisionDestination =
  | {
      to: "/questions";
      search: { tab: "custom"; revise: true };
    }
  | {
      to: "/submit/$questionId";
      params: { questionId: string };
      search: { revise: true };
    };

export type CustomQuestionFormState = {
  task: WritingTaskType;
  essayType: EssayType;
  prompt: string;
  promptImageDataUrl: string | null;
  essayText: string;
};

const DEFAULT_CUSTOM_FORM_STATE: CustomQuestionFormState = {
  task: "task1",
  essayType: "bar chart",
  prompt: "",
  promptImageDataUrl: null,
  essayText: "",
};

function isTrueSearchValue(value: unknown): boolean {
  return value === true || value === "true";
}

export function parseQuestionsSearch(search: Record<string, unknown>): QuestionsSearch {
  const tab = search.tab === "full-test"
    ? "full-test"
    : search.tab === "custom"
      ? "custom"
      : undefined;

  return {
    ...(tab ? { tab } : {}),
    ...(isTrueSearchValue(search.revise) ? { revise: true } : {}),
  };
}

export function parseSubmitSearch(search: Record<string, unknown>): SubmitSearch {
  return {
    revise: isTrueSearchValue(search.revise),
    ...(isTrueSearchValue(search.fullTestTask2Retry) ? { fullTestTask2Retry: true } : {}),
  };
}

export function getRevisionDestination(question: WritingQuestion | null): RevisionDestination | null {
  if (!question) return null;

  if (question.id === "custom") {
    return {
      to: "/questions",
      search: { tab: "custom", revise: true },
    };
  }

  return {
    to: "/submit/$questionId",
    params: { questionId: question.id },
    search: { revise: true },
  };
}

export function createCustomQuestionFormState({
  isRevision,
  selectedQuestion,
  revisionEssayContent,
}: {
  isRevision: boolean;
  selectedQuestion: WritingQuestion | null;
  revisionEssayContent: string | null;
}): CustomQuestionFormState {
  if (!isRevision || selectedQuestion?.id !== "custom") {
    return { ...DEFAULT_CUSTOM_FORM_STATE };
  }

  return {
    task: selectedQuestion.task,
    essayType: selectedQuestion.type as EssayType,
    prompt: selectedQuestion.prompt,
    promptImageDataUrl: selectedQuestion.task === "task1" ? selectedQuestion.imageUrl ?? null : null,
    essayText: revisionEssayContent ?? "",
  };
}

export function shouldSyncStandardQuestion(
  cachedQuestion: WritingQuestion | null,
  fetchedQuestion: WritingQuestion,
): boolean {
  return fetchedQuestion.id !== "custom" && cachedQuestion?.id !== fetchedQuestion.id;
}
