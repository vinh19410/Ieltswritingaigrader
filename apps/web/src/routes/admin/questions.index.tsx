import { createFileRoute } from "@tanstack/react-router";
import { AdminQuestionsList } from "../../app/components/admin-questions-list";

export const Route = createFileRoute("/admin/questions/")({
  component: AdminQuestionsPage,
});

function AdminQuestionsPage() {
  return <AdminQuestionsList />;
}
