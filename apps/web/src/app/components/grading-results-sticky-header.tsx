import { FilePlus2, PencilLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GradingResult, QuestionSummary } from "../app-flow-store";
import { getBandColorClass } from "./grading-band-color";
import { formatEssayTypeLabel, getTaskLabel } from "./grading-results-feedback-sections";
import { ShareSubmissionDialog } from "./share-submission-dialog";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { cn } from "./ui/utils";

/** Scroll margin (header height + breathing room) reused by essay-annotation-view.tsx so
 * scrolled-to annotations are not hidden underneath the sticky header. */
export const ANNOTATION_SCROLL_MARGIN_CLASS = "scroll-mt-[88px]";

interface GradingResultsStickyHeaderProps {
  result: GradingResult;
  question?: QuestionSummary | null;
  onNewEssay?: () => void;
  onReviseEssay?: () => void;
  /**
   * SECURITY: caller must pass an already-gated value, e.g.
   * `showShareActions ? result.submissionId : undefined` (mirrors GradingResults.tsx).
   * Never derive gating from a raw submissionId here.
   */
  submissionId?: string;
  readOnly?: boolean;
}

/**
 * Full-page results summary header: overall band + essay title/task badges + primary actions
 * (Share / Revise / New essay). Renders only in `variant="page"` contexts (see GradingResults.tsx);
 * suppressed for Full Test embedded panels. Non-sticky below `md` to avoid colliding with the
 * app shell's own mobile header (`app-shell.tsx` — `sticky top-0 z-20 md:hidden`).
 */
export function GradingResultsStickyHeader({
  result,
  question,
  onNewEssay,
  onReviseEssay,
  submissionId,
  readOnly = false,
}: GradingResultsStickyHeaderProps) {
  const { t } = useTranslation("common");

  return (
    <header
      className="z-30 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 shadow-sm md:sticky md:top-0"
      data-testid="results-header"
      data-overall-band={result.overallBand.toFixed(1)}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white",
            getBandColorClass(result.overallBand)
          )}
          aria-hidden="true"
        >
          {result.overallBand.toFixed(1)}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold leading-snug" data-testid="results-title">
            {question?.title ?? t("grading.resultsTitle")}
            <span className="sr-only">{` — ${t("grading.overall")}: ${result.overallBand.toFixed(1)}`}</span>
          </h1>
          {question && (
            <div className="mt-0.5 flex flex-wrap gap-1.5">
              <Badge variant="secondary" className="text-[10px]">
                {getTaskLabel(question.task)}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {formatEssayTypeLabel(question.type)}
              </Badge>
            </div>
          )}
        </div>
      </div>

      {/* Defense-in-depth: guard the action cluster on readOnly even though callers already gate submissionId. */}
      {!readOnly && (onNewEssay || onReviseEssay || submissionId) && (
        <div className="flex flex-wrap items-center gap-2" role="group" data-testid="results-actions">
          {submissionId ? (
            <span data-testid="results-share" className="contents">
              <ShareSubmissionDialog
                submissionId={submissionId}
                triggerVariant="outline"
                triggerClassName="w-auto sm:flex-none"
              />
            </span>
          ) : null}
          {onReviseEssay ? (
            <Button type="button" onClick={onReviseEssay} variant="outline" size="sm" data-testid="results-revise-button">
              <PencilLine aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {t("grading.reviseEssay")}
            </Button>
          ) : null}
          {onNewEssay ? (
            <Button type="button" onClick={onNewEssay} variant="default" size="sm" data-testid="results-new-essay-button">
              <FilePlus2 aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {t("grading.newEssay")}
            </Button>
          ) : null}
        </div>
      )}
    </header>
  );
}
