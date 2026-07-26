import type { SubmissionDetail } from "@writebuddy/contracts";
import type { GradingResult } from "../app-flow-store";

/**
 * Admin read-only views must never surface cached rewrite output — those
 * sections render from cached fields regardless of `readOnly`/`submissionId`.
 * Strip them (and any leaked `submissionId`) before handing the grading
 * result to `GradingResults`.
 */
export function stripRewriteFieldsForAdminView(
  gradingResult: NonNullable<SubmissionDetail["gradingResult"]>,
): GradingResult {
  const {
    fullEssayRewrite: _fullEssayRewrite,
    improvedEssayCollocations: _improvedEssayCollocations,
    upgradedBands: _upgradedBands,
    upgradedOverallBand: _upgradedOverallBand,
    submissionId: _submissionId,
    ...rest
  } = gradingResult;
  return rest as GradingResult;
}
