import { createFileRoute } from "@tanstack/react-router";
import { CustomSignUpForm } from "../../app/components/auth/custom-sign-up-form";

export const Route = createFileRoute("/_auth/sign-up")({
  validateSearch: (search: Record<string, unknown>): { returnUrl?: string } => ({
    returnUrl: typeof search.returnUrl === "string" ? search.returnUrl : undefined,
  }),
  component: SignUpRoute,
});

function SignUpRoute() {
  const { returnUrl } = Route.useSearch();
  return <CustomSignUpForm returnUrl={returnUrl} />;
}
