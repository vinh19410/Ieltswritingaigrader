import { createFileRoute } from "@tanstack/react-router";
import { AdminUserDetail } from "../../app/components/admin-user-detail";

export const Route = createFileRoute("/admin/users/$userId/")({
  component: AdminUserDetailRoute,
});

function AdminUserDetailRoute() {
  const { userId } = Route.useParams();
  return <AdminUserDetail userId={userId} />;
}
