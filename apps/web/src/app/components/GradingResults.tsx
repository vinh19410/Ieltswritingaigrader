import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { GradingResult, QuestionSummary } from "../app-flow-store";
import type { EssayAnnotationItem } from "./essay-annotation-view";
import { createEssayAnnotationModel } from "./essay-annotation-view";
import {
  AnnotatedEssaySection,
  QuestionSummarySection,
  ResultActionsSection,
} from "./grading-results-feedback-sections";
import { InlineErrorsSection } from "./grading-results-inline-errors-section";
import { GradingParagraphFeedbackSection } from "./grading-paragraph-feedback-section";
import { GradingVocabularyEnhancementsSection } from "./grading-vocabulary-enhancements-section";
import { GradingFullEssayRewriteSection } from "./grading-full-essay-rewrite-section";
import { CriteriaTabsSection, OverallBandSection } from "./grading-results-score-sections";
import { ScoreDeltaCard } from "./score-delta-card";

interface GradingResultsProps {
  result: GradingResult;
  onNewEssay: () => void;
  onReviseEssay?: () => void;
  essayContent?: string;
  previousResult?: GradingResult | null;
  question?: QuestionSummary | null;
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
}: GradingResultsProps) {
  const reactId = useId();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  const annotationIdPrefix = useMemo(() => `grading-results-${reactId}`, [reactId]);
  const annotationModel = useMemo(
    () => essayContent ? createEssayAnnotationModel(essayContent, result.errors, annotationIdPrefix) : null,
    [annotationIdPrefix, essayContent, result.errors]
  );
  const inlineErrorItems: EssayAnnotationItem[] = annotationModel?.items ?? result.errors.flatMap((errorCategory, categoryIndex) =>
    errorCategory.examples.map((example, exampleIndex) => ({
      id: `${annotationIdPrefix}-unmatched-${categoryIndex}-${exampleIndex}`,
      category: errorCategory.category,
      categoryIndex,
      exampleIndex,
      text: example.text,
      correction: example.correction,
      explanation: example.explanation,
      matched: false,
    }))
  );

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  const scrollToAnnotation = useCallback((item: EssayAnnotationItem) => {
    if (!item.matched) return;
    const target = document.getElementById(item.id);
    if (!target) return;

    target.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
    setActiveAnnotationId(item.id);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setActiveAnnotationId(null), 1800);
  }, []);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      {previousResult && <ScoreDeltaCard previous={previousResult} current={result} />}

      <div className="grid gap-4 xl:grid-cols-2">
        {question && <QuestionSummarySection question={question} />}
        <OverallBandSection result={result} />

        {essayContent && annotationModel && (
          <AnnotatedEssaySection
            content={essayContent}
            errors={result.errors}
            model={annotationModel}
            activeAnnotationId={activeAnnotationId}
          />
        )}
        <InlineErrorsSection items={inlineErrorItems} onSelect={scrollToAnnotation} />

        <CriteriaTabsSection result={result} />
        <GradingParagraphFeedbackSection feedback={result.paragraphFeedback} />
        <GradingVocabularyEnhancementsSection enhancements={result.vocabularyEnhancements} />
        <GradingFullEssayRewriteSection
          submissionId={result.submissionId}
          fullEssayRewrite={result.fullEssayRewrite}
        />
        <ResultActionsSection onNewEssay={onNewEssay} onReviseEssay={onReviseEssay} />
      </div>
    </div>
  );
}
