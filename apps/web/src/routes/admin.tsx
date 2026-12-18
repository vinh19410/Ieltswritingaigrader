import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "../app/admin-shell";
import { AuthTokenProvider } from "../app/auth-token-provider";
import { AdminGate } from "../app/components/admin-gate";
import { MaintenanceGate } from "../app/components/maintenance-gate";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <MaintenanceGate>
      <AuthTokenProvider>
        <AdminGate>
          <AdminShell />
        </AdminGate>
      </AuthTokenProvider>
    </MaintenanceGate>
  );
}
