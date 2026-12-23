import { GradingJobFailedError, GradingStatusUnknownError } from "./grading-job-poller";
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

/**
 * Maps a grading failure to an i18n key. Raw server messages and codes never
 * reach the user. No copy mentions quota: the Worker marks the job failed and
 * releases the slots in two separate writes, so a refund is not guaranteed.
 */
export function getGradingErrorMessageKey(error: unknown): string {
  if (error instanceof UploadFileRejectedError) return UPLOAD_REJECTION_KEYS[error.reason];
  if (error instanceof GradingStatusUnknownError) return "submission:toast.gradingStatusUnknown";
  if (error instanceof GradingJobFailedError && error.errorCode) {
    return JOB_ERROR_CODE_KEYS[error.errorCode] ?? "submission:toast.gradingFailed";
  }
  return "submission:toast.gradingFailed";
}

/** Long enough to read two sentences; Sonner's default is 4 seconds. */
export const GRADING_ERROR_TOAST_DURATION_MS = 10_000;
