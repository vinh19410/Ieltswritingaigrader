import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import type { GradingRewriteResponse, ImprovedEssayCollocation } from "@writebuddy/contracts";
import { generateFullEssayRewrite } from "../api-client";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { createCollocationHighlightSegments } from "./grading-collocation-highlight-segments";
import { GradingUpgradedScoreSummary } from "./grading-upgraded-score-summary";
import {
  getRewriteRequestView,
  getRewriteSectionCacheAvailability,
  getRewriteSectionDisplayModel,
  shouldFetchRewrite,
} from "./grading-rewrite-section-display-model";

interface GradingFullEssayRewriteSectionProps {
  submissionId?: string;
  /** Pre-cached rewrite from saved submission replay */
  fullEssayRewrite?: string;
  /** Pre-cached collocations from saved submission replay */
  improvedEssayCollocations?: ImprovedEssayCollocation[];
  upgradedBands?: UpgradedBands;
  upgradedOverallBand?: number;
  wordCount?: number;
}

type UpgradedBands = NonNullable<GradingRewriteResponse["upgradedBands"]>;

export function GradingFullEssayRewriteSection({
  submissionId,
  fullEssayRewrite: cachedRewrite,
  improvedEssayCollocations: cachedCollocations,
  upgradedBands: cachedUpgradedBands,
  upgradedOverallBand: cachedUpgradedOverallBand,
  wordCount: cachedWordCount,
}: GradingFullEssayRewriteSectionProps) {
  const cacheAvailability = getRewriteSectionCacheAvailability({
    cachedRewrite,
    cachedCollocations,
    cachedUpgradedBands,
    cachedUpgradedOverallBand,
    cachedWordCount,
  });

  // Sync guard so double-clicks in the same frame cannot issue two refetches.
  const retryInFlightRef = useRef(false);

  const { data, isFetching, isError, errorUpdateCount, refetch } = useQuery({
    queryKey: ["grading-rewrite", submissionId],
    queryFn: () => {
      if (!submissionId) throw new Error("submissionId required");
      return generateFullEssayRewrite(submissionId);
    },
    enabled: shouldFetchRewrite(submissionId, cacheAvailability.hasCompleteCachedMetadata),
    // Global query default is retry: 1 — keep override so rewrite never auto-retries.
    retry: false,
    // Error + no data remounts via shouldLoadOnMount unless this is false.
    retryOnMount: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
  });

  const requestView = getRewriteRequestView({
    submissionId,
    isFetching,
    isError,
    // Prefer errorUpdateCount over failureCount (see helper docs).
    errorUpdateCount,
  });

  // Shared viewers have no submissionId; still show complete/replayable cached rewrite.
  if (!submissionId && !cacheAvailability.hasReplayableCachedData) return null;

  // Use cached data only when rewrite and collocations come from the same source.
  const {
    fullEssayRewrite,
    collocations,
    upgradedBands,
    upgradedOverallBand,
    wordCount,
  } = getRewriteSectionDisplayModel({
    endpointData: data,
    cachedRewrite,
    cachedCollocations,
    cachedUpgradedBands,
    cachedUpgradedOverallBand,
    cachedWordCount,
  });

  function handleRetry() {
    if (!requestView.canRetry || retryInFlightRef.current || isFetching) return;
    retryInFlightRef.current = true;
    void refetch().finally(() => {
      retryInFlightRef.current = false;
    });
  }

  return (
    <section className="space-y-3 lg:col-span-2">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Bài viết cải thiện</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {requestView.showLoading && (
            <p className="text-sm text-muted-foreground">Đang tạo bài viết cải thiện...</p>
          )}

          {requestView.showError && (
            <div className="space-y-2">
              <p className="text-sm text-destructive">
                {requestView.canRetry
                  ? "Không thể tạo bài viết cải thiện. Vui lòng thử lại."
                  : "Không thể tạo bài viết cải thiện."}
              </p>
              {requestView.canRetry && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isFetching}
                  onClick={handleRetry}
                >
                  Thử lại
                </Button>
              )}
            </div>
          )}

          {fullEssayRewrite && (
            <>
              {upgradedBands && typeof upgradedOverallBand === "number" && (
                <GradingUpgradedScoreSummary
                  upgradedBands={upgradedBands}
                  upgradedOverallBand={upgradedOverallBand}
                  wordCount={wordCount}
                />
              )}
              <HighlightedRewrite
                fullEssayRewrite={fullEssayRewrite}
                collocations={collocations}
              />
            </>
          )}

          {collocations.length > 0 && (
            <CollocationList collocations={collocations} />
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function HighlightedRewrite({
  fullEssayRewrite,
  collocations,
}: {
  fullEssayRewrite: string;
  collocations: ImprovedEssayCollocation[];
}) {
  const segments = createCollocationHighlightSegments(fullEssayRewrite, collocations);

  return (
    <p className="text-sm leading-relaxed whitespace-pre-line">
      {segments.map((seg, i) =>
        seg.kind === "highlight" ? (
          <mark
            key={i}
            className="bg-yellow-100 dark:bg-yellow-900/40 text-inherit rounded-sm font-medium px-0.5"
            title={seg.phrase}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </p>
  );
}

function CollocationList({ collocations }: { collocations: ImprovedEssayCollocation[] }) {
  return (
    <div className="border-t pt-4">
      <p className="text-sm font-medium mb-3">Từ vựng theo chủ đề</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {collocations.map((col, i) => (
          <div key={i} className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
            <span className="font-medium">{col.phrase}</span>
            <span className="ml-2 text-muted-foreground text-xs">{col.phonetic}</span>
            <p className="mt-0.5 text-muted-foreground">{col.meaningVi}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
