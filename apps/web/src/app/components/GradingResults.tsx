import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { GradingResult, QuestionSummary } from "../app-flow-store";
import type { EssayAnnotationItem, EssayAnnotationSelection } from "./essay-annotation-view";
import { createEssayAnnotationModel } from "./essay-annotation-view";
import {
  AnnotatedEssaySection,
  QuestionSummarySection,
  ResultActionsSection,
  ResultShareTopBar,
} from "./grading-results-feedback-sections";
import { getMatchedInlineErrorItems } from "./grading-results-inline-error-items";
import { getErrorCardId } from "./grading-criteria-inline-errors";
import { GradingFullEssayRewriteSection } from "./grading-full-essay-rewrite-section";
import { getRewriteSectionCacheAvailability } from "./grading-rewrite-section-display-model";
import { CriteriaTabsSection, OverallBandSection } from "./grading-results-score-sections";
import { GradingParagraphFeedbackSection } from "./grading-paragraph-feedback-section";
import { GradingLogicAnalysisSection } from "./grading-logic-analysis-section";
import { GradingSentenceCorrectionsSection } from "./grading-sentence-corrections-section";
import {
  GradingResultsStickyHeader,
  RESULTS_SCROLL_MARGIN_CLASS,
} from "./grading-results-sticky-header";
import { ResultsJumpBar, type ResultsJumpTarget } from "./results-jump-bar";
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
   * Rendering context. "page" (default) shows the sticky summary header (which owns
   * Share/Revise/New) with links to the sections. "embedded" (Full Test panels) suppresses it
   * because Full Test has its own header, and decides on columns from the panel's width.
   */
  variant?: "page" | "embedded";
}

function getScrollBehavior(): ScrollBehavior {
  if (typeof window === "undefined") return "auto";
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function scrollToAndFocus(element: HTMLElement | null, block: ScrollLogicalPosition) {
  if (!element) return;
  element.scrollIntoView({ behavior: getScrollBehavior(), block });
  element.focus({ preventScroll: true });
}

/** Read from the page itself, because an embedded panel splits by its own width, not the window's. */
function isSplitInTwo(element: HTMLElement | null): boolean {
  if (!element) return false;
  return getComputedStyle(element).gridTemplateColumns.split(" ").length > 1;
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
  const { t } = useTranslation("results");
  const isEmbedded = variant === "embedded";
  const reactId = useId();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  const [activeCriterionTab, setActiveCriterionTab] = useState<CriterionTabValue>("taskResponse");
  const [requestedErrorId, setRequestedErrorId] = useState<string | null>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const criteriaSectionRef = useRef<HTMLElement>(null);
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

  const showRequestedCard = useCallback((annotationId: string) => {
    scrollToAndFocus(document.getElementById(getErrorCardId(annotationId)), "center");
    setRequestedErrorId(null);
  }, []);

  const showInEssay = useCallback((item: EssayAnnotationItem) => {
    if (!item.matched) return;
    scrollToAndFocus(document.getElementById(item.id), "center");
    flashAnnotation(item.id);
  }, [flashAnnotation]);

  const showInErrorList = useCallback((annotation: EssayAnnotationSelection) => {
    const { activeAnnotationId: annotationId, activeCriterionTab: tab } =
      getGradingAnnotationSelectionState(annotation);
    if (tab) setActiveCriterionTab(tab);
    flashAnnotation(annotationId);
    setRequestedErrorId(annotationId);
  }, [flashAnnotation]);

  /**
   * Side by side, the card with the fix is next to the essay, so go there. In one column it is
   * far below: keep the reader's place and let the popover explain, as it does for old results
   * whose errors have no criterion and therefore no card.
   */
  const handleAnnotationSelect = useCallback((annotation: EssayAnnotationSelection) => {
    const { activeAnnotationId: annotationId, activeCriterionTab: tab } =
      getGradingAnnotationSelectionState(annotation);
    if (tab && isSplitInTwo(splitRef.current)) {
      showInErrorList(annotation);
      return true;
    }
    if (tab) setActiveCriterionTab(tab);
    flashAnnotation(annotationId);
    return false;
  }, [flashAnnotation, showInErrorList]);

  const handleCriterionSelect = useCallback((tab: CriterionTabValue) => {
    setActiveCriterionTab(tab);
    scrollToAndFocus(criteriaSectionRef.current, "start");
  }, []);

  const handleJump = useCallback((sectionId: string) => {
    scrollToAndFocus(document.getElementById(sectionId), "start");
  }, []);

  const showShareActions = shouldShowResultShareActions({
    submissionId: result.submissionId,
    readOnly,
  });

  const gatedSubmissionId = showShareActions ? result.submissionId : undefined;

  const sectionIds: Record<ResultsJumpTarget, string> = {
    overview: `${annotationIdPrefix}-overview`,
    errors: `${annotationIdPrefix}-errors`,
    logic: `${annotationIdPrefix}-logic`,
    rewrite: `${annotationIdPrefix}-rewrite`,
  };
  // Mirrors when the rewrite section shows anything: it can be requested, or it came with the result.
  const hasRewrite =
    Boolean(result.submissionId) ||
    getRewriteSectionCacheAvailability({
      cachedRewrite: result.fullEssayRewrite,
      cachedCollocations: result.improvedEssayCollocations,
    }).hasReplayableCachedData;
  const sectionsWithData: Record<ResultsJumpTarget, boolean> = {
    overview: true,
    errors: inlineErrorItems.length > 0,
    logic: Boolean(result.logicAnalysis?.length),
    rewrite: hasRewrite,
  };
  const jumpItems = (["overview", "errors", "logic", "rewrite"] as const)
    .filter((target) => sectionsWithData[target])
    .map((target) => ({ target, sectionId: sectionIds[target] }));
  const jumpSectionClassName = cn("outline-none", RESULTS_SCROLL_MARGIN_CLASS);

  const criteriaTabs = (
    <CriteriaTabsSection
      sectionRef={criteriaSectionRef}
      sectionId={sectionIds.errors}
      result={result}
      inlineErrorItems={inlineErrorItems}
      annotationModel={annotationModel}
      activeTab={activeCriterionTab}
      activeAnnotationId={activeAnnotationId}
      requestedErrorId={requestedErrorId}
      onCardReady={showRequestedCard}
      onTabChange={setActiveCriterionTab}
      onSelectError={showInEssay}
      className={RESULTS_SCROLL_MARGIN_CLASS}
    />
  );

  return (
    // The container the embedded columns and the hero measure themselves against.
    <div className="@container mx-auto flex w-full max-w-7xl flex-col gap-4.5">
      {!isEmbedded && (
        <GradingResultsStickyHeader
          result={result}
          question={question}
          onNewEssay={onNewEssay}
          onReviseEssay={onReviseEssay}
          submissionId={gatedSubmissionId}
          readOnly={readOnly}
        >
          <ResultsJumpBar items={jumpItems} onJump={handleJump} />
        </GradingResultsStickyHeader>
      )}

      {isEmbedded && showShareActions && result.submissionId ? (
        <ResultShareTopBar submissionId={result.submissionId} />
      ) : null}

      {previousResult && <ScoreDeltaCard previous={previousResult} current={result} />}

      {isUnderWordCountWarning(result.wordCountWarning) ? (
        <GradingWordCountWarningBanner warning={result.wordCountWarning} />
      ) : null}

      <section
        id={sectionIds.overview}
        tabIndex={-1}
        aria-label={t("overview.title")}
        className={cn("flex flex-col gap-4.5", jumpSectionClassName)}
      >
        <OverallBandSection
          result={result}
          activeTab={activeCriterionTab}
          onSelectCriterion={handleCriterionSelect}
          showMascot={!isEmbedded && !readOnly}
        />
      </section>

      {question ? <QuestionSummarySection question={question} showIdentity={isEmbedded} /> : null}

      {shouldShowStrengthsSummary(result.strengthsSummary) ? (
        <GradingStrengthsSummarySection strengthsSummary={result.strengthsSummary} />
      ) : null}

      {essayContent && annotationModel ? (
        <div
          ref={splitRef}
          className={cn(
            "grid grid-cols-[minmax(0,1fr)] items-start gap-4.5",
            isEmbedded
              ? "@3xl:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]"
              : "lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]"
          )}
        >
          {/* Stays beside the longer column of errors, scrolling on its own when it is taller. */}
          <AnnotatedEssaySection
            content={essayContent}
            errors={result.errors}
            model={annotationModel}
            activeAnnotationId={activeAnnotationId}
            onAnnotationSelect={handleAnnotationSelect}
            onShowInList={showInErrorList}
            className={
              isEmbedded
                ? "@3xl:sticky @3xl:top-4 @3xl:max-h-[calc(100dvh-2rem)]"
                : "lg:sticky lg:top-34 lg:max-h-[calc(100dvh-9.5rem)]"
            }
          />
          {criteriaTabs}
        </div>
      ) : (
        criteriaTabs
      )}

      <div id={sectionIds.logic} tabIndex={-1} className={cn("empty:hidden", jumpSectionClassName)}>
        <GradingLogicAnalysisSection
          logicAnalysis={result.logicAnalysis}
          task={question?.task}
        />
      </div>

      {/*
        Sentence corrections are hidden on Task 2: the full-essay rewrite
        already realizes these sentence rewrites, so the standalone table is
        redundant noise there. The data is still generated, persisted, and fed
        into the rewrite — only its display is suppressed. Gating on
        question?.task fail-open keeps the section when question context is
        unknown or missing.
      */}
      {question?.task !== "task2" && (
        <GradingSentenceCorrectionsSection sentenceCorrections={result.sentenceCorrections} />
      )}
      {/*
        Paragraph-level feedback is Task 1 only. Task 2 gets logicAnalysis as
        its examiner-depth block, so the per-paragraph section is hidden for
        Task 2 across every surface that renders results (live, submission
        detail, shared view, Full Test panels). Gating on question?.task
        fail-open covers unknown/missing question context, while historical
        Task 2 docs that still carry paragraphFeedback are hidden too.
      */}
      {question?.task !== "task2" && (
        <GradingParagraphFeedbackSection feedback={result.paragraphFeedback} />
      )}
      <div id={sectionIds.rewrite} tabIndex={-1} className={cn("empty:hidden", jumpSectionClassName)}>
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
      </div>
      {isEmbedded && (
        <ResultActionsSection
          onNewEssay={onNewEssay}
          onReviseEssay={onReviseEssay}
          submissionId={gatedSubmissionId}
          readOnly={readOnly}
        />
      )}
    </div>
  );
}
