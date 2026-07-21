import {
  hasCompleteImprovedEssayCollocationMatch,
  prepareImprovedEssayCollocationsForRewrite,
  splitImprovedEssayParagraphs,
  type GradingRewriteResponse,
  type ImprovedEssayCollocation,
} from "@writebuddy/contracts";

type UpgradedBands = NonNullable<GradingRewriteResponse["upgradedBands"]>;

export type RewriteSectionCacheAvailability = {
  hasReplayableCachedData: boolean;
  hasCompleteCachedMetadata: boolean;
};

export type RewriteSectionDisplayModelInput = {
  endpointData?: GradingRewriteResponse;
  cachedRewrite?: string;
  cachedCollocations?: ImprovedEssayCollocation[];
  cachedUpgradedBands?: UpgradedBands;
  cachedUpgradedOverallBand?: number;
  cachedWordCount?: number;
};

export type RewriteSectionDisplayModel = {
  fullEssayRewrite?: string;
  collocations: ImprovedEssayCollocation[];
  upgradedBands?: UpgradedBands;
  upgradedOverallBand?: number;
  wordCount?: number;
};

export function getRewriteSectionCacheAvailability({
  cachedRewrite,
  cachedCollocations,
  cachedUpgradedBands,
  cachedUpgradedOverallBand,
  cachedWordCount,
}: RewriteSectionDisplayModelInput): RewriteSectionCacheAvailability {
  const hasReplayableCachedData = Boolean(
    cachedRewrite &&
    cachedCollocations &&
    splitImprovedEssayParagraphs(cachedRewrite) &&
    hasCompleteImprovedEssayCollocationMatch(cachedRewrite, cachedCollocations),
  );
  const hasCompleteCachedMetadata = Boolean(
    hasReplayableCachedData &&
    cachedUpgradedBands &&
    typeof cachedUpgradedOverallBand === "number" &&
    typeof cachedWordCount === "number" &&
    cachedWordCount > 0,
  );

  return { hasReplayableCachedData, hasCompleteCachedMetadata };
}

export function shouldFetchRewrite(
  submissionId: string | undefined,
  hasCompleteCachedMetadata: boolean,
): boolean {
  return Boolean(submissionId) && !hasCompleteCachedMetadata;
}

/** Max rewrite attempts: 1 initial + 1 manual retry. */
export const REWRITE_MAX_ATTEMPTS = 2;

export type RewriteRequestViewInput = {
  submissionId?: string;
  isFetching: boolean;
  isError: boolean;
  /**
   * React Query `errorUpdateCount` — total settled error transitions for this
   * query cache entry. Do NOT use `failureCount`: with `retry: false` RQ resets
   * per-fetch failure counter so it stays 1 after every failed attempt.
   */
  errorUpdateCount: number;
  maxAttempts?: number;
};

export type RewriteRequestView = {
  showLoading: boolean;
  showError: boolean;
  canRetry: boolean;
};

/**
 * Request chrome for the rewrite section (spinner / error / retry).
 * Content from the display model is independent and may still render.
 */
export function getRewriteRequestView({
  submissionId,
  isFetching,
  isError,
  errorUpdateCount,
  maxAttempts = REWRITE_MAX_ATTEMPTS,
}: RewriteRequestViewInput): RewriteRequestView {
  if (isFetching) {
    return { showLoading: true, showError: false, canRetry: false };
  }

  if (isError && Boolean(submissionId)) {
    return {
      showLoading: false,
      showError: true,
      canRetry: errorUpdateCount < maxAttempts,
    };
  }

  return { showLoading: false, showError: false, canRetry: false };
}

export function getRewriteSectionDisplayModel(input: RewriteSectionDisplayModelInput): RewriteSectionDisplayModel {
  const {
    endpointData,
    cachedRewrite,
    cachedCollocations,
    cachedUpgradedBands,
    cachedUpgradedOverallBand,
    cachedWordCount,
  } = input;
  const { hasReplayableCachedData, hasCompleteCachedMetadata } = getRewriteSectionCacheAvailability(input);

  return {
    fullEssayRewrite: endpointData?.fullEssayRewrite ?? (hasReplayableCachedData ? cachedRewrite : undefined),
    collocations: endpointData?.topicCollocations ?? (
      hasReplayableCachedData && cachedRewrite && cachedCollocations
        ? prepareImprovedEssayCollocationsForRewrite(cachedRewrite, cachedCollocations).collocations
        : []
    ),
    upgradedBands: endpointData?.upgradedBands ?? (hasCompleteCachedMetadata ? cachedUpgradedBands : undefined),
    upgradedOverallBand: endpointData?.upgradedOverallBand ?? (
      hasCompleteCachedMetadata ? cachedUpgradedOverallBand : undefined
    ),
    wordCount: endpointData?.wordCount ?? (hasCompleteCachedMetadata ? cachedWordCount : undefined),
  };
}
