import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, RotateCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { SubmissionDetail } from "@writebuddy/contracts";
import type { GradingResult, QuestionSummary } from "../app-flow-store";
import { EmptyState } from "./empty-state";
import { GradingResults } from "./GradingResults";
import { QuestionSummarySection } from "./grading-results-feedback-sections";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

interface SubmissionDetailViewProps {
  submission: SubmissionDetail;
  /** Asks the server again, for an essay that had no result when it was opened. */
  onReload: () => void;
  isReloading?: boolean;
  reloadFailed?: boolean;
}

export function SubmissionDetailView({
  submission,
  onReload,
  isReloading = false,
  reloadFailed = false,
}: SubmissionDetailViewProps) {
  const { t, i18n } = useTranslation("results");
  const navigate = useNavigate();
  const question: QuestionSummary = {
    task: submission.essay.task,
    type: submission.essay.type,
    title: t("detail.title", {
      date: new Date(submission.submittedAt).toLocaleDateString(i18n.language.startsWith("en") ? "en-US" : "vi-VN", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    }),
    prompt: submission.essay.question,
    ...(submission.questionImageUrl ? { imageUrl: submission.questionImageUrl } : {}),
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <Button asChild variant="ghost" size="sm">
        <Link to="/submissions">
          <ArrowLeft aria-hidden="true" />
          {t("detail.back")}
        </Link>
      </Button>

      {submission.gradingResult ? (
        <GradingResults
          result={submission.gradingResult as GradingResult}
          question={question}
          essayContent={submission.essay.content}
          onNewEssay={() => void navigate({ to: "/questions" })}
        />
      ) : (
        <div className="@container flex flex-col gap-4.5">
          <Card>
            <EmptyState
              headingLevel={1}
              title={t("detail.ungraded.title")}
              description={t("detail.ungraded.description")}
              action={
                <div className="flex flex-col items-center gap-2">
                  <Button type="button" disabled={isReloading} onClick={onReload}>
                    <RotateCw aria-hidden="true" />
                    {isReloading ? t("detail.ungraded.reloading") : t("detail.ungraded.reload")}
                  </Button>
                  {reloadFailed && !isReloading ? (
                    <p role="alert" className="text-[0.8125rem] leading-5 text-danger-soft-foreground">
                      {t("detail.ungraded.reloadFailed")}
                    </p>
                  ) : null}
                </div>
              }
            />
          </Card>
          <QuestionSummarySection question={question} showIdentity />
          <Card className="gap-3 px-5 py-4">
            <h2 className="text-base leading-6 font-semibold">{t("detail.ungraded.essayTitle")}</h2>
            <p
              lang="en"
              className="max-w-[75ch] font-serif text-[0.96875rem] leading-[1.95] break-words whitespace-pre-line"
            >
              {submission.essay.content.trim()}
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
