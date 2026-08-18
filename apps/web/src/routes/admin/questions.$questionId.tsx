import { createFileRoute } from "@tanstack/react-router";
import { AdminQuestionEditPage } from "../../app/components/admin-question-edit-page";

export const Route = createFileRoute("/admin/questions/$questionId")({
  component: AdminQuestionEditRoute,
});

function AdminQuestionEditRoute() {
  const { questionId } = Route.useParams();
  return <AdminQuestionEditPage questionId={questionId} />;
}
