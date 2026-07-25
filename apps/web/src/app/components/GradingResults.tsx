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
import { GradingResultExportButton } from "./grading-result-export-button";
import { GradingResultEmailButton } from "./grading-result-email-button";

interface GradingResultsProps {
  result: GradingResult;
  onNewEssay?: () => void;
  onReviseEssay?: () => void;
  essayContent?: string;
  previousResult?: GradingResult | null;
  question?: QuestionSummary | null;
  readOnly?: boolean;
  /** When false, hide single-task Export PDF (e.g. Full Test tabs use combined export). */
  showExport?: boolean;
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
  showExport = true,
}: GradingResultsProps) {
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

  const exportButton = showExport ? (
    <>
      <GradingResultExportButton
        mode="single"
        result={result}
        essayContent={essayContent}
        question={question}
        readOnly={readOnly}
        className="w-full sm:w-auto"
      />
      <GradingResultEmailButton
        mode="single"
        result={result}
        essayContent={essayContent}
        question={question}
        readOnly={readOnly}
        className="w-full sm:w-auto"
      />
    </>
  ) : null;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      {showShareActions && result.submissionId ? (
        <ResultShareTopBar submissionId={result.submissionId} actions={exportButton} />
      ) : exportButton ? (
        <div className="flex flex-wrap justify-end gap-2">{exportButton}</div>
      ) : null}

      {previousResult && <ScoreDeltaCard previous={previousResult} current={result} />}

      {isUnderWordCountWarning(result.wordCountWarning) ? (
        <GradingWordCountWarningBanner warning={result.wordCountWarning} />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {question && <QuestionSummarySection question={question} />}
        <OverallBandSection result={result} />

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
        <GradingFullEssayRewriteSection
          submissionId={result.submissionId}
          fullEssayRewrite={result.fullEssayRewrite}
          improvedEssayCollocations={result.improvedEssayCollocations}
          upgradedBands={result.upgradedBands}
          upgradedOverallBand={result.upgradedOverallBand}
          wordCount={result.wordCount}
        />
        <ResultActionsSection
          onNewEssay={onNewEssay}
          onReviseEssay={onReviseEssay}
          submissionId={showShareActions ? result.submissionId : undefined}
          readOnly={readOnly}
        />
      </div>
    </div>
  );
}
