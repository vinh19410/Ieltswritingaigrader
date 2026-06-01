import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { ArrowLeft } from "lucide-react";
import { GradingResults } from "./GradingResults";
import type { SubmissionDetail } from "@ielts-writing-ai-grader/contracts";
import type { GradingResult } from "../app-flow-store";

interface SubmissionDetailViewProps {
  submission: SubmissionDetail;
}

export function SubmissionDetailView({ submission }: SubmissionDetailViewProps) {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link to="/submissions">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back to History
          </Button>
        </Link>
      </div>

      <div className="rounded-lg border p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-medium">Essay</h3>
          <span className="text-sm text-muted-foreground">
            {submission.wordCount} words &middot; {new Date(submission.submittedAt).toLocaleDateString()}
          </span>
        </div>
        <p className="text-sm text-muted-foreground font-medium">{submission.essay.question}</p>
        <p className="text-sm whitespace-pre-wrap leading-relaxed">{submission.essay.content}</p>
      </div>

      {submission.gradingResult ? (
        <GradingResults
          result={submission.gradingResult as GradingResult}
          onNewEssay={() => void navigate({ to: "/questions" })}
          onViewDrills={() => {
            const topCategory = (submission.gradingResult as GradingResult)?.errors?.[0]?.category;
            void navigate({ to: "/drills", search: topCategory ? { category: topCategory } : {} });
          }}
        />
      ) : (
        <div className="text-center py-8 text-muted-foreground">
          Grading not available for this submission.
        </div>
      )}
    </div>
  );
}
