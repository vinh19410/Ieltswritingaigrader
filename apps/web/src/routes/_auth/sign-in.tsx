import { createFileRoute } from "@tanstack/react-router";
import { CustomSignInForm } from "../../app/components/auth/custom-sign-in-form";

interface SignInSearch {
  returnUrl?: string;
}

export const Route = createFileRoute("/_auth/sign-in")({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    returnUrl: typeof search.returnUrl === "string" ? search.returnUrl : undefined,
  }),
  component: SignInRoute,
});

function SignInRoute() {
  const { returnUrl } = Route.useSearch();
  return <CustomSignInForm returnUrl={returnUrl} />;
}
