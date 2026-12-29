export type LearningContentStep = "writing-guide" | "collocations" | "sample-essay";

export const LEARNING_CONTENT_STEPS: readonly LearningContentStep[] = [
  "writing-guide",
  "collocations",
  "sample-essay",
] as const;

const failedStepByQuestionId = new Map<string, LearningContentStep>();
const inFlightRuns = new Map<string, { questionChanged: boolean }>();

const QUESTION_CHANGED_MESSAGE = "Đề vừa thay đổi, hãy tạo lại 3 nội dung từ đầu.";
const HTTP_CONFLICT = 409;

/** A failure of the linked pipeline, with the step where it stopped. */
export class RegenerateStepError extends Error {
  readonly step: LearningContentStep;

  constructor(step: LearningContentStep, cause: unknown) {
    super(cause instanceof Error ? cause.message : "Tạo lại thất bại", { cause });
    this.name = "RegenerateStepError";
    this.step = step;
  }
}

/**
 * Call when the question or its image changed: content made before the change
 * no longer fits, so the next run starts over and a running one stops early.
 */
export function resetFailedStep(questionId: string): void {
  failedStepByQuestionId.delete(questionId);
  const run = inFlightRuns.get(questionId);
  if (run) run.questionChanged = true;
}

export function isRegenerateAllInFlight(questionId: string): boolean {
  return inFlightRuns.has(questionId);
}

/** The server refuses the essay while the guide or collocations are outdated; only a new guide helps. */
function needsNewGuide(step: LearningContentStep, error: unknown): boolean {
  return step === "sample-essay" && (error as { status?: unknown } | null)?.status === HTTP_CONFLICT;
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
 * questionId so a retry does not re-force a step that already returned 200,
 * unless the question changed since (see `resetFailedStep`).
 * Reload (process restart) starts from G — that is intentional.
 */
export async function runRegenerateAllLearningContent(
  questionId: string,
  deps: RegenerateAllLearningContentDeps,
): Promise<{ failedStep: LearningContentStep | null }> {
  if (inFlightRuns.has(questionId)) {
    throw new Error("Đang tạo lại 3 nội dung cho câu hỏi này.");
  }
  const run = { questionChanged: false };
  inFlightRuns.set(questionId, run);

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
      if (run.questionChanged) throw new RegenerateStepError(step, new Error(QUESTION_CHANGED_MESSAGE));
      deps.onStep?.(step);
      try {
        await runners[step](questionId, { force: true });
        await deps.invalidateAllSurfaces(questionId);
      } catch (error) {
        if (run.questionChanged || needsNewGuide(step, error)) {
          failedStepByQuestionId.delete(questionId);
        } else {
          failedStepByQuestionId.set(questionId, step);
        }
        await deps.invalidateAllSurfaces(questionId);
        throw new RegenerateStepError(step, error);
      }
    }
    if (run.questionChanged) {
      throw new RegenerateStepError("sample-essay", new Error(QUESTION_CHANGED_MESSAGE));
    }

    failedStepByQuestionId.delete(questionId);
    return { failedStep: null };
  } finally {
    inFlightRuns.delete(questionId);
  }
}
