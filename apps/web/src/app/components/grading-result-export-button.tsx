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
import { isGradedFullTestResult } from "./grading-result-pdf-export-model";
import { renderAndDownloadGradingPdf } from "./grading-result-pdf-export";
import {
  buildGradingPdfUiLabels,
  buildTranslatedGradingPdfDocument,
} from "./grading-result-pdf-export-translations";
import {
  hasFullTestExportableContent,
  shouldShowExportPdfAction,
} from "./grading-result-pdf-export-visibility";
import {
  buildGradingPdfScope,
  tryOpenServerGradingPdf,
} from "./grading-server-pdf-client";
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
  fullTestSessionId?: string | null;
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
      const submissionId =
        props.mode === "single"
          ? props.result.submissionId
          : (isGradedFullTestResult(props.task1Result) ? props.task1Result.submissionId : undefined) ??
            (isGradedFullTestResult(props.task2Result) ? props.task2Result.submissionId : undefined);

      const scope = buildGradingPdfScope({
        mode: props.mode,
        submissionId,
        fullTestSessionId: props.mode === "full-test" ? props.fullTestSessionId : null,
      });

      if (scope) {
        const serverResult = await tryOpenServerGradingPdf(scope);
        if (serverResult === "opened") {
          toast.success(t("grading.exportPdf.success"));
          return;
        }
      }

      const documentModel =
        props.mode === "single"
          ? buildTranslatedGradingPdfDocument(t, {
              mode: "single",
              result: props.result,
              essayContent: props.essayContent,
              question: props.question,
            })
          : buildTranslatedGradingPdfDocument(t, {
              mode: "full-test",
              task1Result: props.task1Result,
              task2Result: props.task2Result,
              task1EssayContent: props.task1EssayContent,
              task2EssayContent: props.task2EssayContent,
              task1Question: props.task1Question,
              task2Question: props.task2Question,
            });

      await renderAndDownloadGradingPdf(documentModel, buildGradingPdfUiLabels(t));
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
