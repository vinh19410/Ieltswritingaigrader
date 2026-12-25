import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { submissionDetailQueryOptions } from "../../app/server-state-query-options";
import { SubmissionDetailView } from "../../app/components/submission-detail-view";

export const Route = createFileRoute("/_app/submissions/$submissionId")({
  component: SubmissionDetailRoute,
});

function SubmissionDetailRoute() {
  const { submissionId } = Route.useParams();
  const { data, isFetching, isRefetchError, refetch } = useSuspenseQuery(
    submissionDetailQueryOptions(submissionId),
  );

  return (
    <SubmissionDetailView
      submission={data}
      onReload={() => void refetch()}
      isReloading={isFetching}
      reloadFailed={isRefetchError}
    />
  );
}
