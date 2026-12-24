import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Lock } from "lucide-react";
import { toast } from "sonner";
import { takeAuthCallbackParams } from "../../auth/auth-callback-url";
import { authClient } from "../../auth/auth-client";
import { refreshSession } from "../../auth/auth-context";
import { authErrorMessageKey, settleAuthCall } from "../../auth/auth-error-message";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { WriteBuddyIcon } from "../writebuddy-logo";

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
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-1 text-center">
        <div className="flex justify-center mb-4">
          <WriteBuddyIcon size={64} />
        </div>
        <CardTitle className="text-2xl">{t("resetPassword.title")}</CardTitle>
        {token ? <CardDescription>{t("resetPassword.subtitle")}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">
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
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder={t("signUp.passwordPlaceholder")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10"
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-new-password">{t("resetPassword.confirmPassword")}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirm-new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pl-10"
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
      </CardContent>
    </Card>
  );
}
