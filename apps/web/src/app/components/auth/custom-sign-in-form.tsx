import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Mail, Lock } from "lucide-react";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Alert, AlertDescription } from "../ui/alert";
import { forwardReturnUrl, sanitizeAuthReturnUrl } from "../../auth-return-url";
import { authClient } from "../../auth/auth-client";
import { authErrorMessageKey, settleAuthCall } from "../../auth/auth-error-message";
import { isGoogleSignInEnabled, startGoogleSignIn } from "../../auth/google-sign-in";
import { AuthCard, AuthDivider, GoogleIcon, PasswordVisibilityButton } from "./auth-form-parts";

interface CustomSignInFormProps {
  returnUrl?: string;
  /** The user came from a verification link that no longer works. */
  hasDeadVerifyLink?: boolean;
}

export function CustomSignInForm({ returnUrl, hasDeadVerifyLink = false }: CustomSignInFormProps) {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const safeReturnUrl = sanitizeAuthReturnUrl(returnUrl);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(() => (hasDeadVerifyLink ? t("errors.verifyLinkInvalid") : ""));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email || !password) {
      setError(t('signIn.errors.fillAll'));
      return;
    }

    if (!email.includes("@")) {
      setError(t('signIn.errors.invalidEmail'));
      return;
    }

    setIsSubmitting(true);
    // Success stores the token, and the auth layout then opens `returnUrl`.
    const { errorCode } = await settleAuthCall(
      authClient.signIn.email({ email: email.trim(), password }),
    );
    setIsSubmitting(false);
    if (errorCode) setError(t(authErrorMessageKey(errorCode, 'signIn.errors.signInFailed')));
  };

  const handleGoogleSignIn = () => {
    try {
      startGoogleSignIn(safeReturnUrl);
    } catch {
      setError(t('signIn.errors.googleFailed'));
    }
  };

  return (
    <AuthCard title={t('signIn.title')} description={t('signIn.subtitle')}>
      {isGoogleSignInEnabled && (
        <>
          <Button
            variant="outline"
            className="h-11 w-full"
            onClick={handleGoogleSignIn}
            disabled={isSubmitting}
          >
            <GoogleIcon />
            {t('signIn.continueWithGoogle')}
          </Button>
          <AuthDivider label={t('signIn.orContinueWith')} />
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="email">{t('signIn.email')}</Label>
          <div className="relative">
            <Mail aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder={t('signIn.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 pl-10"
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">{t('signIn.password')}</Label>
          <div className="relative">
            <Lock aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder={t('signIn.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 pr-12 pl-10"
              disabled={isSubmitting}
            />
            <PasswordVisibilityButton isVisible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="link"
              className="h-auto px-0 py-1"
              onClick={() => void navigate({ to: "/forgot-password" })}
            >
              {t('signIn.forgotPassword')}
            </Button>
          </div>
        </div>

        <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
          {isSubmitting ? t('signIn.submitting') : t('signIn.submit')}
        </Button>
      </form>

      <div className="text-center text-sm">
        <span className="text-muted-foreground">{t('signIn.noAccount')}{' '}</span>
        <Button
          variant="link"
          className="h-auto px-0 py-1"
          onClick={() => void navigate({ to: "/sign-up", search: forwardReturnUrl(returnUrl) })}
        >
          {t('signIn.signUpLink')}
        </Button>
      </div>
    </AuthCard>
  );
}
