import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "../app/admin-shell";
import { AdminGate } from "../app/components/admin-gate";
import { MaintenanceGate } from "../app/components/maintenance-gate";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <MaintenanceGate>
      <AdminGate>
        <AdminShell />
      </AdminGate>
    </MaintenanceGate>
  );
}
