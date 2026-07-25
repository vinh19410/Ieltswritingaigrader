import type { FullTestDisplayResult, GradingResult, QuestionSummary } from "../app-flow-store";
import {
  buildFullTestGradingPdfDocument,
  buildSingleGradingPdfDocument,
  type PdfExportDocument,
} from "./grading-result-pdf-export-model";
import type { PdfExportUiLabels } from "./grading-result-print-report-labels";

type TranslateFn = (key: string) => string;

export type BuildGradingPdfExportArgs =
  | {
      mode: "single";
      result: GradingResult;
      essayContent?: string | null;
      question?: QuestionSummary | null;
    }
  | {
      mode: "full-test";
      task1Result: FullTestDisplayResult | null;
      task2Result: FullTestDisplayResult | null;
      task1EssayContent?: string | null;
      task2EssayContent?: string | null;
      task1Question?: QuestionSummary | null;
      task2Question?: QuestionSummary | null;
    };

/** Shared by the Export PDF and Email PDF buttons so both produce the same document model. */
export function buildTranslatedGradingPdfDocument(
  t: TranslateFn,
  args: BuildGradingPdfExportArgs,
): PdfExportDocument {
  const criterionLabels = {
    taskResponse: t("grading.criterionNav.taskResponse"),
    coherenceCohesion: t("grading.criterionNav.coherenceCohesion"),
    lexicalResource: t("grading.criterionNav.lexicalResource"),
    grammaticalRange: t("grading.criterionNav.grammaticalRange"),
  };

  if (args.mode === "single") {
    return buildSingleGradingPdfDocument({
      result: args.result,
      essayContent: args.essayContent,
      question: args.question,
      criterionLabels,
      title: t("grading.exportPdf.singleTitle"),
      disclaimer: t("grading.exportPdf.disclaimer"),
    });
  }

  return buildFullTestGradingPdfDocument({
    task1Result: args.task1Result,
    task2Result: args.task2Result,
    task1EssayContent: args.task1EssayContent,
    task2EssayContent: args.task2EssayContent,
    task1Question: args.task1Question,
    task2Question: args.task2Question,
    criterionLabels,
    title: t("grading.exportPdf.fullTestTitle"),
    disclaimer: t("grading.exportPdf.disclaimer"),
    unavailableLabels: {
      missing: t("grading.exportPdf.unavailableMissing"),
      noResponse: t("grading.exportPdf.unavailableNoResponse"),
    },
  });
}

/** Print/capture UI labels shared by both PDF-producing buttons. */
export function buildGradingPdfUiLabels(t: TranslateFn): Partial<PdfExportUiLabels> {
  return {
    overall: t("grading.overall"),
    strengths: t("grading.strengths"),
    improvements: t("grading.improvements"),
    suggestions: t("grading.suggestions"),
    commonErrors: t("grading.commonErrors"),
    correction: t("grading.correction"),
    essay: t("grading.exportPdf.essay"),
    improvedEssay: t("grading.exportPdf.improvedEssay"),
    strengthsSummary: t("grading.strengthsSummary.title"),
    prompt: t("grading.exportPdf.prompt"),
    wordCount: t("grading.exportPdf.wordCount"),
    task1: t("fullTest.setup.task1Label"),
    task2: t("fullTest.setup.task2Label"),
    unavailable: t("grading.exportPdf.unavailable"),
  };
}
