import { useRef, type MouseEvent } from "react";
import { CircleAlert, RotateCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { GradingRewriteResponse, ImprovedEssayCollocation } from "@writebuddy/contracts";
import { useTranslation } from "react-i18next";
import { generateFullEssayRewrite } from "../api-client";
import { Alert, AlertDescription } from "./ui/alert";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { HighlightedRewrite } from "./grading-highlighted-rewrite";
import { GradingUpgradedScoreSummary, type OriginalBands } from "./grading-upgraded-score-summary";
import {
  getRewriteRequestView,
  getRewriteSectionCacheAvailability,
  getRewriteSectionDisplayModel,
  shouldFetchRewrite,
} from "./grading-rewrite-section-display-model";
import { RewriteProgressPanel } from "./rewrite-progress-panel";
import { useWaitTelemetry } from "../hooks/use-wait-telemetry";

interface GradingFullEssayRewriteSectionProps {
  submissionId?: string;
  /** Pre-cached rewrite from saved submission replay */
  fullEssayRewrite?: string;
  /** Pre-cached collocations from saved submission replay */
  improvedEssayCollocations?: ImprovedEssayCollocation[];
  upgradedBands?: UpgradedBands;
  upgradedOverallBand?: number;
  wordCount?: number;
  /** Presentational-only original (pre-rewrite) bands from the already-fetched result (RT2). */
  originalOverallBand?: number;
  originalBands?: OriginalBands;
}

type UpgradedBands = NonNullable<GradingRewriteResponse["upgradedBands"]>;

export function GradingFullEssayRewriteSection({
  submissionId,
  fullEssayRewrite: cachedRewrite,
  improvedEssayCollocations: cachedCollocations,
  upgradedBands: cachedUpgradedBands,
  upgradedOverallBand: cachedUpgradedOverallBand,
  wordCount: cachedWordCount,
  originalOverallBand,
  originalBands,
}: GradingFullEssayRewriteSectionProps) {
  const { t } = useTranslation("results");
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
  useWaitTelemetry("rewrite", isFetching, submissionId);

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

  // Nothing requested, failed or stored yet (offline, for example): no empty card.
  if (!requestView.showLoading && !requestView.showError && !fullEssayRewrite && collocations.length === 0) {
    return null;
  }

  function handleRetry(event: MouseEvent<HTMLButtonElement>) {
    if (!requestView.canRetry || retryInFlightRef.current || isFetching) return;
    retryInFlightRef.current = true;
    // The button goes away while the request runs, so hand its focus to the section.
    event.currentTarget.closest("section")?.focus({ preventScroll: true });
    void refetch().finally(() => {
      retryInFlightRef.current = false;
    });
  }

  return (
    <section tabIndex={-1} aria-label={t("rewrite.title")} className="outline-none">
      <Card className="gap-4.5 p-5">
        <div className="space-y-0.5">
          <h2 className="text-base leading-6 font-semibold">{t("rewrite.title")}</h2>
          {fullEssayRewrite && (
            <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("rewrite.subtitle")}</p>
          )}
        </div>

        {requestView.showLoading && <RewriteProgressPanel isFetching={isFetching} />}

        {requestView.showError && (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertDescription className="gap-2.5">
              <p>{requestView.canRetry ? t("rewrite.error") : t("rewrite.errorFinal")}</p>
              {requestView.canRetry && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isFetching}
                  onClick={handleRetry}
                >
                  <RotateCw aria-hidden="true" />
                  {t("rewrite.retry")}
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}

        {fullEssayRewrite && (
          <>
            {upgradedBands && typeof upgradedOverallBand === "number" && (
              <GradingUpgradedScoreSummary
                upgradedBands={upgradedBands}
                upgradedOverallBand={upgradedOverallBand}
                wordCount={wordCount}
                originalOverallBand={originalOverallBand}
                originalBands={originalBands}
              />
            )}
            <HighlightedRewrite
              fullEssayRewrite={fullEssayRewrite}
              collocations={collocations}
            />
          </>
        )}

        {collocations.length > 0 && <CollocationList collocations={collocations} />}
      </Card>
    </section>
  );
}

function CollocationList({ collocations }: { collocations: ImprovedEssayCollocation[] }) {
  const { t } = useTranslation("results");

  return (
    <div className="space-y-2.5">
      <h3 className="text-sm leading-5.5 font-semibold">{t("rewrite.collocationsTitle")}</h3>
      <ul className="grid gap-2 @3xl:grid-cols-2">
        {collocations.map((col, i) => (
          <li key={i} className="min-w-0 rounded-lg border px-3.5 py-2.5 text-sm leading-5.5 break-words">
            <p>
              <span lang="en" className="font-semibold text-brand-soft-foreground">{col.phrase}</span>{" "}
              <span className="text-xs text-muted-foreground">{col.phonetic}</span>
            </p>
            <p className="text-muted-foreground">{col.meaningVi}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
