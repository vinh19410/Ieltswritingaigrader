import { AuthenticateWithRedirectCallback } from "@clerk/clerk-react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_auth/sso-callback")({
  component: SSOCallbackRoute,
});

function SSOCallbackRoute() {
  return <AuthenticateWithRedirectCallback />;
}
