import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/questions")({
  component: AdminQuestionsLayout,
});

function AdminQuestionsLayout() {
  return <Outlet />;
}
