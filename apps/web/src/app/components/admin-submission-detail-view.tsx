import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { GradingResults } from "./GradingResults";
import { stripRewriteFieldsForAdminView } from "./admin-grading-result-helpers";
import type { SubmissionDetail } from "@writebuddy/contracts";

interface AdminSubmissionDetailViewProps {
  userId: string;
  submission: SubmissionDetail;
}

export function AdminSubmissionDetailView({ userId, submission }: AdminSubmissionDetailViewProps) {
  const { t } = useTranslation("common");

  return (
    <div className="space-y-6">
      <Link to="/admin/users/$userId" params={{ userId }}>
        <Button variant="ghost" size="sm">
          <ArrowLeft aria-hidden="true" />
          {t("savedSubmission.backToHistory")}
        </Button>
      </Link>

      {submission.gradingResult ? (
        <GradingResults
          result={stripRewriteFieldsForAdminView(submission.gradingResult)}
          question={{
            task: submission.essay.task,
            type: submission.essay.type,
            title: t("savedSubmission.title"),
            prompt: submission.essay.question,
            imageUrl: submission.questionImageUrl ?? undefined,
          }}
          essayContent={submission.essay.content}
          readOnly
        />
      ) : (
        <div className="text-center py-8 text-muted-foreground">
          {t("savedSubmission.gradingUnavailable")}
        </div>
      )}
    </div>
  );
}
