import type { TFunction } from "i18next";
import { toast } from "sonner";
import {
  GradingJobFailedError,
  GradingRequestError,
  GradingStatusUnknownError,
  isAbortError,
} from "./grading-job-poller";
import { isDraftStillOpen } from "./open-draft";
import { UploadFileRejectedError, type UploadFileRejection } from "./r2-presigned-upload";

const UPLOAD_REJECTION_KEYS: Record<UploadFileRejection, string> = {
  unsupported: "common:customQuestion.essayUploadUnsupported",
  empty: "submission:toast.fileUnreadable",
  "too-large": "common:customQuestion.essayUploadTooBig",
};

/** Failed-job codes where sending the same file again cannot succeed. */
const JOB_ERROR_CODE_KEYS: Record<string, string> = {
  EXTRACTION_EMPTY: "submission:toast.fileUnreadable",
  PAYLOAD_TOO_LARGE: "common:customQuestion.essayUploadTooBig",
};

/** The request itself was refused, so sending it again unchanged cannot succeed. */
const REJECTED_REQUEST_STATUSES = new Set([400, 413, 422]);

/** A 401 sends the learner to the sign-in page, which discards whatever is in the editor. */
function leavesForSignIn(error: unknown): boolean {
  const source = error instanceof GradingStatusUnknownError ? error.cause : error;
  return source instanceof GradingRequestError && source.status === 401;
}

/**
 * Maps a grading failure to an i18n key, or null when there is nothing to tell the learner.
 * Raw server messages and codes never reach the user. `draftOpen` says whether the submitted
 * writing is still in an editor on screen; only then may the copy promise that it is.
 */
export function getGradingErrorMessageKey(error: unknown, draftOpen: boolean): string | null {
  if (isAbortError(error)) return null;
  if (error instanceof UploadFileRejectedError) return UPLOAD_REJECTION_KEYS[error.reason];
  if (error instanceof GradingRequestError && REJECTED_REQUEST_STATUSES.has(error.status)) {
    return "submission:toast.gradingRejected";
  }
  if (error instanceof GradingJobFailedError && error.errorCode) {
    const key = JOB_ERROR_CODE_KEYS[error.errorCode];
    if (key) return key;
  }

  const key = error instanceof GradingStatusUnknownError
    ? "submission:toast.gradingStatusUnknown"
    : "submission:toast.gradingFailed";
  return draftOpen && !leavesForSignIn(error) ? `${key}DraftKept` : key;
}

/** Long enough to read two sentences; Sonner's default is 4 seconds. */
export const GRADING_ERROR_TOAST_DURATION_MS = 10_000;

/** `submitted` holds the essay texts exactly as sent; leave it empty for an uploaded file. */
export function showGradingErrorToast(t: TFunction, error: unknown, submitted: readonly string[]): void {
  const key = getGradingErrorMessageKey(error, isDraftStillOpen(submitted));
  if (!key) return;
  console.error("[grading] submission failed", error);
  toast.error(t(key), { duration: GRADING_ERROR_TOAST_DURATION_MS });
}
