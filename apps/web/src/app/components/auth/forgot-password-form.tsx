import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Mail } from "lucide-react";
import { authClient } from "../../auth/auth-client";
import { authErrorMessageKey, settleAuthCall } from "../../auth/auth-error-message";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { AuthCard } from "./auth-form-parts";
import { useTurnstile } from "./turnstile-widget";

export function ForgotPasswordForm() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const captcha = useTurnstile();

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const address = email.trim();
    if (!address.includes("@")) {
      setError(t("errors.invalidEmail"));
      return;
    }
    if (!captcha.isReady) {
      setError(t("errors.captchaRequired"));
      return;
    }

    setIsSubmitting(true);
    const { errorCode } = await settleAuthCall(
      authClient.requestPasswordReset({
        email: address,
        redirectTo: `${window.location.origin}/reset-password`,
        fetchOptions: { headers: captcha.headers },
      }),
    );
    setIsSubmitting(false);
    captcha.reset();

    if (errorCode) {
      setError(t(authErrorMessageKey(errorCode, "forgotPassword.failed")));
      return;
    }
    // The same answer whether or not the account exists.
    setSentTo(address);
  };

  return (
    <AuthCard
      title={sentTo ? t("forgotPassword.sentTitle") : t("forgotPassword.title")}
      description={
        sentTo ? t("forgotPassword.sentMessage", { email: sentTo }) : t("forgotPassword.subtitle")
      }
    >
      {sentTo ? null : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="forgot-email">{t("signIn.email")}</Label>
            <div className="relative">
              <Mail aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder={t("signIn.emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 pl-10"
                disabled={isSubmitting}
              />
            </div>
          </div>

          {captcha.widget}

          <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
            {isSubmitting ? t("forgotPassword.submitting") : t("forgotPassword.submit")}
          </Button>
        </form>
      )}

      <div className="text-center text-sm">
        <Button
          variant="link"
          className="h-auto px-0 py-1"
          onClick={() => void navigate({ to: "/sign-in" })}
        >
          {t("forgotPassword.backToSignIn")}
        </Button>
      </div>
    </AuthCard>
  );
}
