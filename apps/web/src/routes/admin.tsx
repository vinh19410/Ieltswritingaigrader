import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "../app/admin-shell";
import { AuthTokenProvider } from "../app/auth-token-provider";
import { AdminGate } from "../app/components/admin-gate";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  return (
    <AuthTokenProvider>
      <AdminGate>
        <AdminShell />
      </AdminGate>
    </AuthTokenProvider>
  );
}
