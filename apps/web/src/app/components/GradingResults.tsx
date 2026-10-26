import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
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
import { GradingParagraphFeedbackSection } from "./grading-paragraph-feedback-section";
import { GradingLogicAnalysisSection } from "./grading-logic-analysis-section";
import { GradingSentenceCorrectionsSection } from "./grading-sentence-corrections-section";
import { GradingResultsStickyHeader } from "./grading-results-sticky-header";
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
   * Share/Revise/New). "embedded" (Full Test panels) suppresses it because Full Test has
   * its own header. Both variants use the same full-page single-column body.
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

  const gatedSubmissionId = showShareActions ? result.submissionId : undefined;

  const annotatedEssay =
    essayContent && annotationModel ? (
      <AnnotatedEssaySection
        content={essayContent}
        errors={result.errors}
        model={annotationModel}
        activeAnnotationId={activeAnnotationId}
        onAnnotationSelect={handleAnnotationSelect}
      />
    ) : null;

  const criteriaTabs = (
    <CriteriaTabsSection
      result={result}
      inlineErrorItems={inlineErrorItems}
      annotationModel={annotationModel}
      activeTab={activeCriterionTab}
      onTabChange={setActiveCriterionTab}
      onSelectError={scrollToAnnotation}
    />
  );

  const questionCard = question ? <QuestionSummarySection question={question} /> : null;
  const strengthsCard = shouldShowStrengthsSummary(result.strengthsSummary) ? (
    <GradingStrengthsSummarySection strengthsSummary={result.strengthsSummary} />
  ) : null;

  // Cards are paired two-up (left/right) on standalone page surfaces to match the Stitch v2
  // reference; Full Test embedded panels can be half-viewport wide, so they stack. Each pair grid
  // has exactly two equal children (no col-span), avoiding the implicit-column bug, and stacks below lg.
  const pairClassName = isEmbedded
    ? "flex flex-col gap-4 md:gap-5"
    : "grid gap-4 md:gap-5 lg:grid-cols-2 lg:items-start";
  const renderPair = (left: ReactNode, right: ReactNode) =>
    left && right ? (
      <div className={pairClassName}>
        {left}
        {right}
      </div>
    ) : (
      <>
        {left}
        {right}
      </>
    );

  return (
    <div
      className="mx-auto w-full max-w-7xl space-y-4 md:space-y-5"
      data-testid="grading-results"
      data-agent-state="ready"
      data-variant={variant}
      data-submission-id={result.submissionId ?? undefined}
      data-overall-band={result.overallBand.toFixed(1)}
      data-task={question?.task}
      data-active-criterion-tab={activeCriterionTab}
      data-error-count={inlineErrorItems.length}
    >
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

      {/* Full-page single-column body (both page and embedded variants). A flex column — not a
          grid — so the grid-only `lg:col-span-2` classes some cards carry stay inert; a col-span-2
          item inside a 1-col grid would otherwise synthesise an implicit 2nd column at ≥lg and break
          the layout (the Full Test bug). The hero leads the report per Stitch v2. */}
      <div className="flex flex-col gap-4 md:gap-5">
        <OverallBandSection result={result} />

        {/* Paired two-up on page surfaces: question prompt + strengths summary, then annotated
            essay (left) + criteria tabs (right). Each falls back to full-width if its partner
            is absent, and stacks on mobile / in Full Test embedded panels. */}
        {renderPair(questionCard, strengthsCard)}
        {renderPair(annotatedEssay, criteriaTabs)}

        <GradingLogicAnalysisSection
          logicAnalysis={result.logicAnalysis}
          task={question?.task}
        />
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
