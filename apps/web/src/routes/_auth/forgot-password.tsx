import { createFileRoute } from "@tanstack/react-router";
import { ForgotPasswordForm } from "../../app/components/auth/forgot-password-form";

export const Route = createFileRoute("/_auth/forgot-password")({
  component: ForgotPasswordForm,
});
