import { useAuth } from "@clerk/clerk-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type {
  FullTestDisplayResult,
  GradingResult,
  QuestionSummary,
} from "../app-flow-store";
import { userSettingsQueryOptions } from "../server-state-query-options";
import {
  isFullTestSettled,
  resolveFullTestOverallBand,
  resolveFullTestSubmissionId,
} from "./grading-auto-email-visibility";
import { GradingAutoEmailPrompt } from "./grading-auto-email-prompt";
import { isGradedFullTestResult } from "./grading-result-pdf-export-model";
import { hasFullTestExportableContent } from "./grading-result-pdf-export-visibility";
import type { BuildGradingPdfExportArgs } from "./grading-result-pdf-export-translations";
import { useGradingResultAutoEmail } from "./use-grading-result-auto-email";

type SingleProps = {
  mode: "single";
  result: GradingResult;
  essayContent?: string | null;
  question?: QuestionSummary | null;
  readOnly?: boolean;
};

type FullTestProps = {
  mode: "full-test";
  task1Result: FullTestDisplayResult | null;
  task2Result: FullTestDisplayResult | null;
  task1EssayContent?: string | null;
  task2EssayContent?: string | null;
  task1Question?: QuestionSummary | null;
  task2Question?: QuestionSummary | null;
  fullTestSessionId?: string | null;
  readOnly?: boolean;
};

export type GradingPostGradeAutoEmailProps = SingleProps | FullTestProps;

/**
 * Mounts on the grading-success/results path only (not on historical submission-detail
 * views) so opting in means "email me after each grade", not "email me every time I open
 * an old submission". Renders the one-time Enable/Not-now prompt and, once opted in,
 * triggers the soft-fail auto-send.
 */
export function GradingPostGradeAutoEmail(props: GradingPostGradeAutoEmailProps) {
  const { t } = useTranslation("common");
  const { isSignedIn } = useAuth();
  const { data: settings } = useQuery(userSettingsQueryOptions());

  const submissionId =
    props.mode === "single"
      ? props.result.submissionId
      : resolveFullTestSubmissionId(props.task1Result, props.task2Result);

  const overallBand =
    props.mode === "single"
      ? props.result.overallBand
      : resolveFullTestOverallBand(props.task1Result, props.task2Result);

  // Prompt visibility matches the manual Email PDF button (shows as soon as one task is graded).
  const hasExportableContent =
    props.mode === "single"
      ? true
      : hasFullTestExportableContent({
          task1IsGraded: isGradedFullTestResult(props.task1Result),
          task2IsGraded: isGradedFullTestResult(props.task2Result),
        });

  // Auto-send waits for the Full Test combined PDF to be complete (both tasks settled).
  const readyToSend = props.mode === "single" ? true : isFullTestSettled(props.task1Result, props.task2Result);

  const documentArgs: BuildGradingPdfExportArgs | null =
    props.mode === "single"
      ? { mode: "single", result: props.result, essayContent: props.essayContent, question: props.question }
      : readyToSend
        ? {
            mode: "full-test",
            task1Result: props.task1Result,
            task2Result: props.task2Result,
            task1EssayContent: props.task1EssayContent,
            task2EssayContent: props.task2EssayContent,
            task1Question: props.task1Question,
            task2Question: props.task2Question,
          }
        : null;

  useGradingResultAutoEmail({
    enabled: Boolean(isSignedIn) && !props.readOnly && settings?.emailGradingPdf === true,
    submissionId,
    fullTestSessionId: props.mode === "full-test" ? props.fullTestSessionId : null,
    mode: props.mode,
    readyToSend,
    overallBand,
    documentArgs,
    t,
  });

  return (
    <GradingAutoEmailPrompt
      submissionId={submissionId}
      readOnly={props.readOnly}
      isSignedIn={isSignedIn}
      hasExportableContent={hasExportableContent}
      promptSeen={settings?.emailGradingPdfPromptSeen}
    />
  );
}
