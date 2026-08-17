export type LearningContentStep = "writing-guide" | "collocations" | "sample-essay";

export const LEARNING_CONTENT_STEPS: readonly LearningContentStep[] = [
  "writing-guide",
  "collocations",
  "sample-essay",
] as const;

const failedStepByQuestionId = new Map<string, LearningContentStep>();
const inFlightQuestionIds = new Set<string>();

export function resetFailedStep(questionId: string): void {
  failedStepByQuestionId.delete(questionId);
  inFlightQuestionIds.delete(questionId);
}

export function isRegenerateAllInFlight(questionId: string): boolean {
  return inFlightQuestionIds.has(questionId);
}

export function peekFailedStep(questionId: string): LearningContentStep | undefined {
  return failedStepByQuestionId.get(questionId);
}

/** First step this question should run: remembered fail, or guide. */
export function startStepFor(questionId: string): LearningContentStep {
  return failedStepByQuestionId.get(questionId) ?? "writing-guide";
}

export function stepNumber(step: LearningContentStep): 1 | 2 | 3 {
  return (LEARNING_CONTENT_STEPS.indexOf(step) + 1) as 1 | 2 | 3;
}

type ForceFn = (id: string, options: { force: boolean }) => Promise<unknown>;

export type RegenerateAllLearningContentDeps = {
  regenerateWritingGuide: ForceFn;
  regenerateCollocations: ForceFn;
  regenerateSampleEssay: ForceFn;
  invalidateAllSurfaces: (id: string) => Promise<unknown>;
  onStep?: (step: LearningContentStep) => void;
};

/**
 * Sequential G → C → E with force. Remembers the first failed step per
 * questionId so a retry does not re-force a step that already returned 200.
 * Reload (process restart) starts from G — that is intentional.
 */
export async function runRegenerateAllLearningContent(
  questionId: string,
  deps: RegenerateAllLearningContentDeps,
): Promise<{ failedStep: LearningContentStep | null }> {
  if (inFlightQuestionIds.has(questionId)) {
    throw new Error("Đang tạo lại 3 nội dung cho câu hỏi này.");
  }
  inFlightQuestionIds.add(questionId);

  const start = startStepFor(questionId);
  const startIndex = LEARNING_CONTENT_STEPS.indexOf(start);
  const runners: Record<LearningContentStep, ForceFn> = {
    "writing-guide": deps.regenerateWritingGuide,
    collocations: deps.regenerateCollocations,
    "sample-essay": deps.regenerateSampleEssay,
  };

  try {
    for (const step of LEARNING_CONTENT_STEPS) {
      if (LEARNING_CONTENT_STEPS.indexOf(step) < startIndex) continue;
      deps.onStep?.(step);
      try {
        await runners[step](questionId, { force: true });
        await deps.invalidateAllSurfaces(questionId);
      } catch (error) {
        failedStepByQuestionId.set(questionId, step);
        await deps.invalidateAllSurfaces(questionId);
        throw error;
      }
    }

    failedStepByQuestionId.delete(questionId);
    return { failedStep: null };
  } finally {
    inFlightQuestionIds.delete(questionId);
  }
}
