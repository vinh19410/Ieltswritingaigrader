import { createFileRoute } from "@tanstack/react-router";
import { parseVerifyLinkError, type VerifyLinkError } from "../../app/auth/auth-error-message";
import { CustomSignInForm } from "../../app/components/auth/custom-sign-in-form";

interface SignInSearch {
  returnUrl?: string;
  error?: VerifyLinkError;
}

export const Route = createFileRoute("/_auth/sign-in")({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    returnUrl: typeof search.returnUrl === "string" ? search.returnUrl : undefined,
    error: parseVerifyLinkError(search.error),
  }),
  component: SignInRoute,
});

function SignInRoute() {
  const { returnUrl, error } = Route.useSearch();
  return <CustomSignInForm returnUrl={returnUrl} hasDeadVerifyLink={error !== undefined} />;
}
