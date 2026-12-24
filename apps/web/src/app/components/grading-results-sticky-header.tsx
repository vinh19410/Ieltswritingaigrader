import { FilePlus2, PencilLine } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { GradingResult, QuestionSummary } from "../app-flow-store";
import { formatEssayTypeLabel, getTaskLabel } from "./grading-results-feedback-sections";
import { ShareSubmissionDialog } from "./share-submission-dialog";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

/** Keeps a section that was scrolled to clear of the bar stuck above it: the app's own on phones,
 * this header with its section links from `md`. */
export const RESULTS_SCROLL_MARGIN_CLASS = "scroll-mt-20 md:scroll-mt-36";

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
  /** Links to the sections below; they stay in view together with the header. */
  children?: ReactNode;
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
  children,
}: GradingResultsStickyHeaderProps) {
  const { t } = useTranslation("common");

  return (
    // The page colour behind the card hides content scrolling past its rounded corners.
    <div className="z-30 bg-background md:sticky md:top-0 md:-my-2 md:py-2">
      <header className="rounded-xl border bg-card shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
            <div
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground tabular-nums"
              aria-hidden="true"
            >
              {result.overallBand.toFixed(1)}
            </div>
            <div className="min-w-0">
              <h1 className="text-base leading-6 font-bold md:truncate">
                {question?.title ?? t("grading.resultsTitle")}
              </h1>
              {question && (
                <div className="mt-0.5 flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{getTaskLabel(question.task)}</Badge>
                  <Badge variant="outline">{formatEssayTypeLabel(question.type)}</Badge>
                </div>
              )}
            </div>
          </div>

          {/* Defense-in-depth: guard the action cluster on readOnly even though callers already gate submissionId. */}
          {!readOnly && (onNewEssay || onReviseEssay || submissionId) && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {submissionId ? (
                <ShareSubmissionDialog
                  submissionId={submissionId}
                  triggerVariant="outline"
                  triggerClassName="w-auto sm:flex-none max-sm:px-3 max-sm:[&>span]:sr-only"
                />
              ) : null}
              {onReviseEssay ? (
                <Button type="button" onClick={onReviseEssay} variant="outline" className="max-sm:flex-1">
                  <PencilLine aria-hidden="true" />
                  {t("grading.reviseEssay")}
                </Button>
              ) : null}
              {onNewEssay ? (
                <Button type="button" onClick={onNewEssay} className="max-sm:flex-1">
                  <FilePlus2 aria-hidden="true" />
                  {t("grading.newEssay")}
                </Button>
              ) : null}
            </div>
          )}
        </div>
        {children}
      </header>
    </div>
  );
}
