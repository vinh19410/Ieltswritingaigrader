import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/submissions")({
  component: SubmissionsLayout,
});

function SubmissionsLayout() {
  return <Outlet />;
}
