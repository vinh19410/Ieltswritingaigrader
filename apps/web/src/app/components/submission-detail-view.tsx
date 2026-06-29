import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { ArrowLeft } from "lucide-react";
import { GradingResults } from "./GradingResults";
import type { SubmissionDetail } from "@writebuddy/contracts";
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

      {submission.gradingResult ? (
        <GradingResults
          result={submission.gradingResult as GradingResult}
          question={{
            task: submission.essay.task,
            type: submission.essay.type,
            title: "Saved submission",
            prompt: submission.essay.question,
          }}
          essayContent={submission.essay.content}
          onNewEssay={() => void navigate({ to: "/questions" })}
        />
      ) : (
        <div className="text-center py-8 text-muted-foreground">
          Grading not available for this submission.
        </div>
      )}
    </div>
  );
}
