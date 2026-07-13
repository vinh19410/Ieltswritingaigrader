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
