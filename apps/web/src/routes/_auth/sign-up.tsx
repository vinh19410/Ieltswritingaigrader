import { createFileRoute } from "@tanstack/react-router";
import { CustomSignUpForm } from "../../app/components/auth/custom-sign-up-form";

export const Route = createFileRoute("/_auth/sign-up")({
  component: SignUpRoute,
});

function SignUpRoute() {
  return <CustomSignUpForm />;
}
