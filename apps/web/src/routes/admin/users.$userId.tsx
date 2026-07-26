import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/users/$userId")({
  component: AdminUserLayout,
});

function AdminUserLayout() {
  return <Outlet />;
}
