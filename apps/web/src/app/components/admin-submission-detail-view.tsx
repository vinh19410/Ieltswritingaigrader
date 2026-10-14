import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "./ui/button";
import { GradingResults } from "./GradingResults";
import { stripRewriteFieldsForAdminView } from "./admin-grading-result-helpers";
import type { SubmissionDetail } from "@writebuddy/contracts";

interface AdminSubmissionDetailViewProps {
  userId: string;
  submission: SubmissionDetail;
}

export function AdminSubmissionDetailView({ userId, submission }: AdminSubmissionDetailViewProps) {
  return (
    <div className="space-y-6">
      <Link to="/admin/users/$userId" params={{ userId }}>
        <Button variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to History
        </Button>
      </Link>

      {submission.gradingResult ? (
        <GradingResults
          result={stripRewriteFieldsForAdminView(submission.gradingResult)}
          question={{
            task: submission.essay.task,
            type: submission.essay.type,
            title: "Saved submission",
            prompt: submission.essay.question,
            imageUrl: submission.questionImageUrl ?? undefined,
          }}
          essayContent={submission.essay.content}
          readOnly
        />
      ) : (
        <div className="text-center py-8 text-muted-foreground">
          Grading not available for this submission.
        </div>
      )}
    </div>
  );
}
