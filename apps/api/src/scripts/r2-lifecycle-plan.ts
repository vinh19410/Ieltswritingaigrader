import type { LifecycleRule } from '@aws-sdk/client-s3';
import type { R2LifecycleRuleSummary } from './r2-storage-client';

export const RECOMMENDED_ABORT_MULTIPART_RULE_ID = 'wb-abort-incomplete-multipart-7d';
export const RECOMMENDED_EXPIRE_TMP_RULE_ID = 'wb-expire-tmp-grading-uploads-1d';

export interface LifecyclePlanOptions {
  abortMultipartDays?: number;
  expireTmpDays?: number;
}

export interface LifecyclePlanResult {
  changed: boolean;
  addedRuleIds: string[];
  finalRules: LifecycleRule[];
}

/**
 * Merges recommended R2 storage hygiene rules onto existing bucket rules without
 * overwriting or removing any operator-defined rules.
 */
export function buildRecommendedLifecycleRules(
  existingRules: readonly R2LifecycleRuleSummary[],
  options: LifecyclePlanOptions = {},
): LifecyclePlanResult {
  const abortDays = options.abortMultipartDays ?? 7;
  const expireTmpDays = options.expireTmpDays ?? 1;

  const finalRules: LifecycleRule[] = existingRules.map((r) => r.raw);
  const addedRuleIds: string[] = [];

  const hasAbortRule = existingRules.some(
    (r) =>
      r.status === 'Enabled' &&
      r.prefix === '' &&
      r.abortIncompleteMultipartUploadDays !== undefined,
  );

  if (!hasAbortRule) {
    finalRules.push({
      ID: RECOMMENDED_ABORT_MULTIPART_RULE_ID,
      Status: 'Enabled',
      Filter: { Prefix: '' },
      AbortIncompleteMultipartUpload: { DaysAfterInitiation: abortDays },
    });
    addedRuleIds.push(RECOMMENDED_ABORT_MULTIPART_RULE_ID);
  }

  const hasExpireTmpRule = existingRules.some(
    (r) =>
      r.status === 'Enabled' &&
      r.expirationDays !== undefined &&
      (r.prefix === 'tmp/grading-uploads/' || r.prefix === 'tmp/' || r.prefix === ''),
  );

  if (!hasExpireTmpRule) {
    finalRules.push({
      ID: RECOMMENDED_EXPIRE_TMP_RULE_ID,
      Status: 'Enabled',
      Filter: { Prefix: 'tmp/grading-uploads/' },
      Expiration: { Days: expireTmpDays },
    });
    addedRuleIds.push(RECOMMENDED_EXPIRE_TMP_RULE_ID);
  }

  return {
    changed: addedRuleIds.length > 0,
    addedRuleIds,
    finalRules,
  };
}
