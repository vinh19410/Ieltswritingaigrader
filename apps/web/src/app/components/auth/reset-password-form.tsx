import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { takeAuthCallbackParams } from "../../auth/auth-callback-url";
import { authClient } from "../../auth/auth-client";
import { refreshSession } from "../../auth/auth-context";
import { authErrorMessageKey, settleAuthCall } from "../../auth/auth-error-message";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { AuthCard, PasswordVisibilityButton } from "./auth-form-parts";

const MIN_PASSWORD_LENGTH = 8;

/** The emailed link brings either `token`, or `error` when it is no longer valid. */
function takeResetToken(): string | null {
  const { search } = takeAuthCallbackParams();
  return search.has("error") ? null : search.get("token");
}

export function ResetPasswordForm() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();

  const [token, setToken] = useState(takeResetToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!token) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t("errors.passwordTooShort"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("signUp.errors.passwordMismatch"));
      return;
    }

    setIsSubmitting(true);
    const { errorCode } = await settleAuthCall(
      authClient.resetPassword({ token, newPassword: password }),
    );
    if (errorCode === "INVALID_TOKEN") {
      setToken(null);
      return;
    }
    if (errorCode) {
      setError(t(authErrorMessageKey(errorCode, "resetPassword.failed")));
      setIsSubmitting(false);
      return;
    }

    toast.success(t("resetPassword.success"));
    // The change ended every session, including one this browser may still hold.
    await refreshSession();
    void navigate({ to: "/sign-in", replace: true });
  };

  return (
    <AuthCard
      title={t("resetPassword.title")}
      description={token ? t("resetPassword.subtitle") : null}
    >
      {token ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="new-password">{t("resetPassword.newPassword")}</Label>
            <div className="relative">
              <Lock aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
              <Input
                id="new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                aria-describedby="new-password-hint"
                placeholder={t("signUp.passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 pr-12 pl-10"
                disabled={isSubmitting}
              />
              <PasswordVisibilityButton isVisible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
            </div>
            <p id="new-password-hint" className="text-xs text-muted-foreground">
              {t("signUp.passwordHint")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-new-password">{t("resetPassword.confirmPassword")}</Label>
            <div className="relative">
              <Lock aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
              <Input
                id="confirm-new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-11 pl-10"
                disabled={isSubmitting}
              />
            </div>
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
            {isSubmitting ? t("resetPassword.submitting") : t("resetPassword.submit")}
          </Button>
        </form>
      ) : (
        <>
          <Alert variant="destructive">
            <AlertDescription>{t("errors.resetLinkInvalid")}</AlertDescription>
          </Alert>
          <Button className="w-full" size="lg" onClick={() => void navigate({ to: "/forgot-password" })}>
            {t("resetPassword.requestNewLink")}
          </Button>
        </>
      )}
    </AuthCard>
  );
}
