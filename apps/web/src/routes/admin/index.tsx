import { createFileRoute } from "@tanstack/react-router";
import { AdminUsageDashboard } from "../../app/components/admin-usage-dashboard";

export const Route = createFileRoute("/admin/")({
  component: AdminUsagePage,
});

function AdminUsagePage() {
  return <AdminUsageDashboard />;
}
