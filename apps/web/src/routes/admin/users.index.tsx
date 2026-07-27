import { createFileRoute } from "@tanstack/react-router";
import { AdminUsersList } from "../../app/components/admin-users-list";

export const Route = createFileRoute("/admin/users/")({
  component: AdminUsersPage,
});

function AdminUsersPage() {
  return <AdminUsersList />;
}
