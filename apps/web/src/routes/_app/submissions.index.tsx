import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { submissionsQueryOptions } from "../../app/server-state-query-options";
import { SubmissionHistoryList } from "../../app/components/submission-history-list";
import { Button } from "../../app/components/ui/button";
import { FileText } from "lucide-react";

export const Route = createFileRoute("/_app/submissions/")({
  component: SubmissionsIndexRoute,
});

function SubmissionsIndexRoute() {
  const [page, setPage] = useState(1);
  const { data } = useSuspenseQuery(submissionsQueryOptions(page, 10));

  if (data.total === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-4">
        <FileText className="h-12 w-12 text-muted-foreground" />
        <h2 className="text-xl font-semibold">No essays yet</h2>
        <p className="text-muted-foreground text-center max-w-md">
          Start practicing to see your submission history here.
        </p>
        <Link to="/questions">
          <Button>Browse Questions</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My History</h1>
        <p className="text-muted-foreground">Review your past essay submissions and scores.</p>
      </div>
      <SubmissionHistoryList data={data} onPageChange={setPage} />
    </div>
  );
}
