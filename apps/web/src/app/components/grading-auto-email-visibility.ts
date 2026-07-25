import type { FullTestDisplayResult } from "../app-flow-store";
import { fullTestOverallBand } from "./full-test-overall-band";
import { getFullTestTaskBand } from "./full-test-result-display";
import {
  hasFullTestExportableContent,
  shouldShowExportPdfAction,
} from "./grading-result-pdf-export-visibility";
import { isGradedFullTestResult } from "./grading-result-pdf-export-model";

export function resolveFullTestSubmissionId(
  task1Result: FullTestDisplayResult | null,
  task2Result: FullTestDisplayResult | null,
): string | undefined {
  if (isGradedFullTestResult(task1Result)) return task1Result.submissionId;
  if (isGradedFullTestResult(task2Result)) return task2Result.submissionId;
  return undefined;
}

export function resolveFullTestOverallBand(
  task1Result: FullTestDisplayResult | null,
  task2Result: FullTestDisplayResult | null,
): number | undefined {
  const task1Band = getFullTestTaskBand(task1Result);
  const task2Band = getFullTestTaskBand(task2Result);
  if (task1Result && task2Result && task1Band != null && task2Band != null) {
    return fullTestOverallBand(task1Band, task2Band);
  }
  return task1Band ?? task2Band ?? undefined;
}

/** True once both Full Test tasks have settled (graded or no-response) so the combined PDF is complete. */
export function isFullTestSettled(
  task1Result: FullTestDisplayResult | null,
  task2Result: FullTestDisplayResult | null,
): boolean {
  if (!task1Result || !task2Result) return false;
  return hasFullTestExportableContent({
    task1IsGraded: isGradedFullTestResult(task1Result),
    task2IsGraded: isGradedFullTestResult(task2Result),
  });
}

/** Gates the one-time "Enable auto-email" prompt: owner-facing, has a submission, decision not yet made. */
export function shouldShowAutoEmailPrompt(input: {
  readOnly?: boolean;
  isSignedIn?: boolean;
  hasExportableContent: boolean;
  submissionId: string | undefined;
  promptSeen: boolean | undefined;
}): boolean {
  if (!input.submissionId) return false;
  if (input.promptSeen !== false) return false;
  return shouldShowExportPdfAction({
    readOnly: input.readOnly,
    isSignedIn: input.isSignedIn,
    hasExportableContent: input.hasExportableContent,
  });
}

/** Gates the post-grade auto-send: opted in, has a submission ready to email, not already attempted. */
export function shouldAutoSendGradingEmail(input: {
  emailGradingPdfEnabled: boolean | undefined;
  submissionId: string | undefined;
  readyToSend: boolean;
  alreadyAttempted: boolean;
}): boolean {
  if (input.emailGradingPdfEnabled !== true) return false;
  if (!input.submissionId) return false;
  if (!input.readyToSend) return false;
  return !input.alreadyAttempted;
}
