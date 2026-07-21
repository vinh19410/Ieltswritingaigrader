import { useState } from "react";
import { useAuth } from "@clerk/clerk-react";
import { useTranslation } from "react-i18next";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type {
  FullTestDisplayResult,
  GradingResult,
  QuestionSummary,
} from "../app-flow-store";
import { Button } from "./ui/button";
import {
  buildFullTestGradingPdfDocument,
  buildSingleGradingPdfDocument,
  isGradedFullTestResult,
} from "./grading-result-pdf-export-model";
import { renderAndDownloadGradingPdf } from "./grading-result-pdf-export";
import {
  hasFullTestExportableContent,
  shouldShowExportPdfAction,
} from "./grading-result-pdf-export-visibility";
import { cn } from "./ui/utils";

type SingleExportProps = {
  mode: "single";
  result: GradingResult;
  essayContent?: string | null;
  question?: QuestionSummary | null;
  readOnly?: boolean;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
};

type FullTestExportProps = {
  mode: "full-test";
  task1Result: FullTestDisplayResult | null;
  task2Result: FullTestDisplayResult | null;
  task1EssayContent?: string | null;
  task2EssayContent?: string | null;
  task1Question?: QuestionSummary | null;
  task2Question?: QuestionSummary | null;
  readOnly?: boolean;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
};

export type GradingResultExportButtonProps = SingleExportProps | FullTestExportProps;

export function GradingResultExportButton(props: GradingResultExportButtonProps) {
  const { t } = useTranslation("common");
  const { isSignedIn } = useAuth();
  const [exporting, setExporting] = useState(false);

  const hasExportableContent =
    props.mode === "single"
      ? true
      : hasFullTestExportableContent({
          task1IsGraded: isGradedFullTestResult(props.task1Result),
          task2IsGraded: isGradedFullTestResult(props.task2Result),
        });

  const visible = shouldShowExportPdfAction({
    readOnly: props.readOnly,
    isSignedIn,
    hasExportableContent,
  });

  if (!visible) return null;

  const handleExport = async () => {
    setExporting(true);
    try {
      const criterionLabels = {
        taskResponse: t("grading.criterionNav.taskResponse"),
        coherenceCohesion: t("grading.criterionNav.coherenceCohesion"),
        lexicalResource: t("grading.criterionNav.lexicalResource"),
        grammaticalRange: t("grading.criterionNav.grammaticalRange"),
      };

      const documentModel =
        props.mode === "single"
          ? buildSingleGradingPdfDocument({
              result: props.result,
              essayContent: props.essayContent,
              question: props.question,
              criterionLabels,
              title: t("grading.exportPdf.singleTitle"),
              disclaimer: t("grading.exportPdf.disclaimer"),
            })
          : buildFullTestGradingPdfDocument({
              task1Result: props.task1Result,
              task2Result: props.task2Result,
              task1EssayContent: props.task1EssayContent,
              task2EssayContent: props.task2EssayContent,
              task1Question: props.task1Question,
              task2Question: props.task2Question,
              criterionLabels,
              title: t("grading.exportPdf.fullTestTitle"),
              disclaimer: t("grading.exportPdf.disclaimer"),
              unavailableLabels: {
                missing: t("grading.exportPdf.unavailableMissing"),
                noResponse: t("grading.exportPdf.unavailableNoResponse"),
              },
            });

      await renderAndDownloadGradingPdf(documentModel, {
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
      });
      toast.success(t("grading.exportPdf.success"));
    } catch (error) {
      console.error(error);
      toast.error(t("grading.exportPdf.error"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Button
      type="button"
      variant={props.variant ?? "outline"}
      className={cn("gap-2", props.className)}
      disabled={exporting}
      onClick={() => void handleExport()}
    >
      {exporting ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <FileDown className="size-4" aria-hidden="true" />
      )}
      {exporting ? t("grading.exportPdf.loading") : t("grading.exportPdf.button")}
    </Button>
  );
}
