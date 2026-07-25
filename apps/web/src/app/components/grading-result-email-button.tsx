import { useState } from "react";
import { useAuth } from "@clerk/clerk-react";
import { useTranslation } from "react-i18next";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import type {
  FullTestDisplayResult,
  GradingResult,
  QuestionSummary,
} from "../app-flow-store";
import { Button } from "./ui/button";
import { GradingEmailError } from "../api-client";
import { renderGradingPdfToUint8Array } from "./grading-result-pdf-export";
import {
  buildGradingPdfUiLabels,
  buildTranslatedGradingPdfDocument,
} from "./grading-result-pdf-export-translations";
import { isGradedFullTestResult } from "./grading-result-pdf-export-model";
import {
  hasFullTestExportableContent,
  shouldShowExportPdfAction,
} from "./grading-result-pdf-export-visibility";
import {
  buildGradingPdfScope,
  emailGradingPdf,
  tryEmailServerGradingReport,
} from "./grading-server-pdf-client";
import { fullTestOverallBand } from "./full-test-overall-band";
import { getFullTestTaskBand } from "./full-test-result-display";
import { cn } from "./ui/utils";

type SingleEmailProps = {
  mode: "single";
  result: GradingResult;
  essayContent?: string | null;
  question?: QuestionSummary | null;
  readOnly?: boolean;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
};

type FullTestEmailProps = {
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

export type GradingResultEmailButtonProps = SingleEmailProps | FullTestEmailProps;

function submissionIdOfFullTestResult(result: FullTestDisplayResult | null): string | undefined {
  return isGradedFullTestResult(result) ? result.submissionId : undefined;
}

/** Ownership is enforced server-side too; a missing submissionId means the report can't be tied to a submission yet. */
function resolveSubmissionId(props: GradingResultEmailButtonProps): string | undefined {
  if (props.mode === "single") return props.result.submissionId;
  return submissionIdOfFullTestResult(props.task1Result) ?? submissionIdOfFullTestResult(props.task2Result);
}

function resolveOverallBand(props: GradingResultEmailButtonProps): number | undefined {
  if (props.mode === "single") return props.result.overallBand;
  const task1Band = getFullTestTaskBand(props.task1Result);
  const task2Band = getFullTestTaskBand(props.task2Result);
  if (props.task1Result && props.task2Result && task1Band != null && task2Band != null) {
    return fullTestOverallBand(task1Band, task2Band);
  }
  return task1Band ?? task2Band ?? undefined;
}

function resolveEmailErrorMessageKey(error: unknown): string {
  if (error instanceof GradingEmailError) {
    if (error.status === 422) return "grading.emailPdf.errorNoVerifiedEmail";
    if (error.status === 429) return "grading.emailPdf.errorRateLimited";
    if (error.status === 502) return "grading.emailPdf.errorSendFailed";
  }
  return "grading.emailPdf.error";
}

export function GradingResultEmailButton(props: GradingResultEmailButtonProps) {
  const { t } = useTranslation("common");
  const { isSignedIn } = useAuth();
  const [sending, setSending] = useState(false);

  const hasExportableContent =
    props.mode === "single"
      ? true
      : hasFullTestExportableContent({
          task1IsGraded: isGradedFullTestResult(props.task1Result),
          task2IsGraded: isGradedFullTestResult(props.task2Result),
        });

  const submissionId = resolveSubmissionId(props);

  const visible = Boolean(submissionId) && shouldShowExportPdfAction({
    readOnly: props.readOnly,
    isSignedIn,
    hasExportableContent,
  });

  if (!visible) return null;

  const handleSend = async () => {
    if (!submissionId) return;
    setSending(true);
    try {
      const scope = buildGradingPdfScope({
        mode: props.mode,
        submissionId,
        fullTestSessionId: props.mode === "full-test" ? props.fullTestSessionId : null,
      });

      if (scope) {
        const serverResult = await tryEmailServerGradingReport(scope);
        if (serverResult === "sent") {
          toast.success(t("grading.emailPdf.success"));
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

      const { bytes, filename } = await renderGradingPdfToUint8Array(
        documentModel,
        buildGradingPdfUiLabels(t),
      );

      await emailGradingPdf(submissionId, bytes, filename, {
        mode: props.mode,
        overallBand: resolveOverallBand(props),
      });
      toast.success(t("grading.emailPdf.success"));
    } catch (error) {
      console.error(error);
      toast.error(t(resolveEmailErrorMessageKey(error)));
    } finally {
      setSending(false);
    }
  };

  return (
    <Button
      type="button"
      variant={props.variant ?? "outline"}
      className={cn("gap-2", props.className)}
      disabled={sending}
      onClick={() => void handleSend()}
    >
      {sending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Mail className="size-4" aria-hidden="true" />
      )}
      {sending ? t("grading.emailPdf.loading") : t("grading.emailPdf.button")}
    </Button>
  );
}
