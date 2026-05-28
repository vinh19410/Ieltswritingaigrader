import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "../app/app-shell";
import { AuthTokenProvider } from "../app/auth-token-provider";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  return (
    <AuthTokenProvider>
      <AppShell />
    </AuthTokenProvider>
  );
}
