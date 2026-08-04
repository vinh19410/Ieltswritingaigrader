import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { GradingResult, QuestionSummary } from "../app-flow-store";
import type { EssayAnnotationItem } from "./essay-annotation-view";
import { createEssayAnnotationModel } from "./essay-annotation-view";
import {
  AnnotatedEssaySection,
  QuestionSummarySection,
  ResultActionsSection,
  ResultShareTopBar,
} from "./grading-results-feedback-sections";
import { getMatchedInlineErrorItems } from "./grading-results-inline-error-items";
import { GradingFullEssayRewriteSection } from "./grading-full-essay-rewrite-section";
import { CriteriaTabsSection, OverallBandSection } from "./grading-results-score-sections";
import { GradingResultsStickyHeader } from "./grading-results-sticky-header";
import { GradingParagraphFeedbackSection } from "./grading-paragraph-feedback-section";
import { ScoreDeltaCard } from "./score-delta-card";
import type { CriterionTabValue } from "./grading-criterion-tab-values";
import { getGradingAnnotationSelectionState } from "./grading-annotation-selection";
import { shouldShowResultShareActions } from "./share-url-helpers";
import {
  GradingWordCountWarningBanner,
  isUnderWordCountWarning,
} from "./grading-word-count-warning-banner";
import {
  GradingStrengthsSummarySection,
  shouldShowStrengthsSummary,
} from "./grading-strengths-summary-section";
import { cn } from "./ui/utils";

interface GradingResultsProps {
  result: GradingResult;
  onNewEssay?: () => void;
  onReviseEssay?: () => void;
  essayContent?: string;
  previousResult?: GradingResult | null;
  question?: QuestionSummary | null;
  readOnly?: boolean;
  /**
   * Rendering context. "page" (default) shows the sticky summary header and owns
   * Share/Revise/New once (RT3). "embedded" (Full Test two-panel grid) suppresses the
   * sticky header and collapses the inner grid to one column (RT6).
   */
  variant?: "page" | "embedded";
}

function getScrollBehavior(): ScrollBehavior {
  if (typeof window === "undefined") return "auto";
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

export function GradingResults({
  result,
  onNewEssay,
  onReviseEssay,
  essayContent,
  previousResult,
  question,
  readOnly = false,
  variant = "page",
}: GradingResultsProps) {
  const isEmbedded = variant === "embedded";
  const reactId = useId();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  const [activeCriterionTab, setActiveCriterionTab] = useState<CriterionTabValue>("taskResponse");
  const annotationIdPrefix = useMemo(() => `grading-results-${reactId}`, [reactId]);
  const annotationModel = useMemo(
    () => essayContent ? createEssayAnnotationModel(essayContent, result.errors, annotationIdPrefix) : null,
    [annotationIdPrefix, essayContent, result.errors]
  );
  const inlineErrorItems = getMatchedInlineErrorItems(annotationModel);

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  const flashAnnotation = useCallback((annotationId: string) => {
    setActiveAnnotationId(annotationId);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setActiveAnnotationId(null), 1800);
  }, []);

  const scrollToAnnotation = useCallback((item: EssayAnnotationItem) => {
    if (!item.matched) return;
    const target = document.getElementById(item.id);
    if (!target) return;

    const selection = getGradingAnnotationSelectionState(item);
    if (selection.activeCriterionTab) setActiveCriterionTab(selection.activeCriterionTab);

    target.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
    flashAnnotation(selection.activeAnnotationId);
  }, [flashAnnotation]);

  const handleAnnotationSelect = useCallback((annotation: { id: string; criterion?: EssayAnnotationItem["criterion"] }) => {
    const selection = getGradingAnnotationSelectionState(annotation);
    if (selection.activeCriterionTab) setActiveCriterionTab(selection.activeCriterionTab);
    flashAnnotation(selection.activeAnnotationId);
  }, [flashAnnotation]);

  const showShareActions = shouldShowResultShareActions({
    submissionId: result.submissionId,
    readOnly,
  });

  // RT3: in page variant the sticky header is the single owner of Share/Revise/New —
  // ResultShareTopBar + ResultActionsSection stay only for the embedded (Full Test) variant,
  // which keeps its pre-existing behavior unchanged.
  const gatedSubmissionId = showShareActions ? result.submissionId : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 md:space-y-5">
      {!isEmbedded && (
        <GradingResultsStickyHeader
          result={result}
          question={question}
          onNewEssay={onNewEssay}
          onReviseEssay={onReviseEssay}
          submissionId={gatedSubmissionId}
          readOnly={readOnly}
        />
      )}

      {isEmbedded && showShareActions && result.submissionId ? (
        <ResultShareTopBar submissionId={result.submissionId} />
      ) : null}

      {previousResult && <ScoreDeltaCard previous={previousResult} current={result} />}

      {isUnderWordCountWarning(result.wordCountWarning) ? (
        <GradingWordCountWarningBanner warning={result.wordCountWarning} />
      ) : null}

      {/* Embedded (Full Test panel) stacks as a flex column, NOT a 1-col grid: several section
          cards carry `lg:col-span-2`, and a col-span-2 item inside a single-column grid forces CSS
          grid to synthesise an implicit second column at ≥lg, squeezing the span-1 cards (RT6). A
          plain flex column makes those grid-only col-span classes inert so everything is full-width. */}
      <div className={cn("gap-4 md:gap-5", isEmbedded ? "flex flex-col" : "grid lg:grid-cols-2")}>
        {/* Hero (full-width, lg:col-span-2) leads the report per Stitch v2; placed before the
            single-column Question card so the sparse lg grid never leaves an empty cell (RT5/I1). */}
        <OverallBandSection result={result} />
        {question && <QuestionSummarySection question={question} />}

        {shouldShowStrengthsSummary(result.strengthsSummary) ? (
          <GradingStrengthsSummarySection strengthsSummary={result.strengthsSummary} />
        ) : null}

        {essayContent && annotationModel && (
          <AnnotatedEssaySection
            content={essayContent}
            errors={result.errors}
            model={annotationModel}
            activeAnnotationId={activeAnnotationId}
            onAnnotationSelect={handleAnnotationSelect}
          />
        )}

        <CriteriaTabsSection
          result={result}
          inlineErrorItems={inlineErrorItems}
          annotationModel={annotationModel}
          activeTab={activeCriterionTab}
          onTabChange={setActiveCriterionTab}
          onSelectError={scrollToAnnotation}
        />
        <GradingParagraphFeedbackSection feedback={result.paragraphFeedback} />
        <GradingFullEssayRewriteSection
          submissionId={result.submissionId}
          fullEssayRewrite={result.fullEssayRewrite}
          improvedEssayCollocations={result.improvedEssayCollocations}
          upgradedBands={result.upgradedBands}
          upgradedOverallBand={result.upgradedOverallBand}
          wordCount={result.wordCount}
          originalOverallBand={result.overallBand}
          originalBands={{
            taskResponse: result.taskResponse.band,
            coherenceCohesion: result.coherenceCohesion.band,
            lexicalResource: result.lexicalResource.band,
            grammaticalRange: result.grammaticalRange.band,
          }}
        />
        {isEmbedded && (
          <ResultActionsSection
            onNewEssay={onNewEssay}
            onReviseEssay={onReviseEssay}
            submissionId={gatedSubmissionId}
            readOnly={readOnly}
          />
        )}
      </div>
    </div>
  );
}
