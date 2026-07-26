import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { adminUserSubmissionDetailQueryOptions } from "../../app/server-state-query-options";
import { AdminSubmissionDetailView } from "../../app/components/admin-submission-detail-view";

export const Route = createFileRoute(
  "/admin/users/$userId/submissions/$submissionId",
)({
  component: AdminUserSubmissionDetailRoute,
});

function AdminUserSubmissionDetailRoute() {
  const { userId, submissionId } = Route.useParams();
  const { data } = useSuspenseQuery(
    adminUserSubmissionDetailQueryOptions(userId, submissionId),
  );

  return <AdminSubmissionDetailView userId={userId} submission={data} />;
}
