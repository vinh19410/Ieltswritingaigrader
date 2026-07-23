import { createFileRoute } from "@tanstack/react-router";
import { AdminFeedbackInbox } from "../../app/components/admin-feedback-inbox";

export const Route = createFileRoute("/admin/feedback")({
  component: AdminFeedbackPage,
});

function AdminFeedbackPage() {
  return <AdminFeedbackInbox />;
}
