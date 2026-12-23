import type { TFunction } from "i18next";
import { ESSAY_CONTENT_MAX_LENGTH } from "@writebuddy/contracts";
import { formatQuotaReset } from "./quota-reset-format";

interface SubmitBlockers {
  isTooLong: boolean;
  /** Set only when today's gradings are used up. */
  quotaResetAt?: string;
}

/** Explains, in the learner's language, why a written draft cannot be submitted yet. */
export function getSubmitBlockedReason(
  t: TFunction,
  language: string,
  { isTooLong, quotaResetAt }: SubmitBlockers,
): string | null {
  const reasons: string[] = [];
  if (isTooLong) reasons.push(t("submission:tooLongSubmitHint", { limit: ESSAY_CONTENT_MAX_LENGTH }));
  if (quotaResetAt !== undefined) {
    const { time, date } = formatQuotaReset(quotaResetAt, language);
    reasons.push(t("submission:quotaSubmitHint", { when: `${time} ${date}`.trim() }));
  }
  return reasons.length > 0 ? reasons.join(" ") : null;
}
