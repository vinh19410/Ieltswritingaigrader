import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Mail, Lock, User } from "lucide-react";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Alert, AlertDescription } from "../ui/alert";
import { forwardReturnUrl, sanitizeAuthReturnUrl } from "../../auth-return-url";
import { buildSignInRedirectHref } from "../../auth-sign-in-redirect";
import { authClient } from "../../auth/auth-client";
import { authErrorMessageKey, settleAuthCall } from "../../auth/auth-error-message";
import { isGoogleSignInEnabled, startGoogleSignIn } from "../../auth/google-sign-in";
import { AuthCard, AuthDivider, GoogleIcon, PasswordVisibilityButton } from "./auth-form-parts";
import { useTurnstile } from "./turnstile-widget";

const MAX_NAME_LENGTH = 100;
// New tab, so what is typed in the form is not lost.
const legalLinkProps = {
  target: "_blank",
  rel: "noopener noreferrer",
  className:
    "rounded-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
};

export function CustomSignUpForm({ returnUrl }: { returnUrl?: string }) {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const captcha = useTurnstile();

  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [error, setError] = useState("");
  const [isEmailTaken, setIsEmailTaken] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsEmailTaken(false);

    if (!email || !password || !confirmPassword || !name.trim()) {
      setError(t('signUp.errors.fillAll'));
      return;
    }
    if (!email.includes("@")) {
      setError(t('signUp.errors.invalidEmail'));
      return;
    }
    if (password.length < 8) {
      setError(t('signUp.errors.passwordLength'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('signUp.errors.passwordMismatch'));
      return;
    }
    if (!agreedToTerms) {
      setError(t('signUp.errors.acceptTerms'));
      return;
    }
    if (!captcha.isReady) {
      setError(t('errors.captchaRequired'));
      return;
    }

    const address = email.trim();
    setIsSubmitting(true);
    // Success stores the token, and the auth layout then opens `returnUrl`.
    const { data, errorCode } = await settleAuthCall(
      authClient.signUp.email({
        name: name.trim(),
        email: address,
        password,
        callbackURL: `${window.location.origin}${returnUrl ? buildSignInRedirectHref(returnUrl) : "/sign-in"}`,
        fetchOptions: { headers: captcha.headers },
      }),
    );
    setIsSubmitting(false);
    captcha.reset();

    if (errorCode) {
      const messageKey = authErrorMessageKey(errorCode, 'signUp.errors.signUpFailed');
      setError(t(messageKey));
      setIsEmailTaken(['errors.emailExists', 'errors.emailMayExist'].includes(messageKey));
      return;
    }
    // No token: the account waits until its email address is verified.
    if (!data?.token) setVerificationEmail(address);
  };

  const handleGoogleSignUp = () => {
    try {
      startGoogleSignIn(sanitizeAuthReturnUrl(returnUrl));
    } catch {
      setError(t('signUp.errors.googleFailed'));
    }
  };

  if (verificationEmail) {
    return (
      <AuthCard
        title={t('checkEmail.title')}
        description={t('checkEmail.subtitle', { email: verificationEmail })}
        visual={
          <div className="flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
            <Mail className="size-6" aria-hidden="true" />
          </div>
        }
      >
        <Button className="w-full" size="lg" onClick={() => void navigate({ to: "/sign-in", search: forwardReturnUrl(returnUrl) })}>
          {t('checkEmail.backToSignIn')}
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t('signUp.title')} description={t('signUp.subtitle')}>
      {isGoogleSignInEnabled && (
        <>
          <Button
            variant="outline"
            className="h-11 w-full"
            onClick={handleGoogleSignUp}
            disabled={isSubmitting}
          >
            <GoogleIcon />
            {t('signUp.continueWithGoogle')}
          </Button>
          <AuthDivider label={t('signUp.orContinueWith')} />
        </>
      )}

      <form onSubmit={handleSignUp} className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>
              {error}
              {isEmailTaken && (
                <div className="flex flex-wrap gap-x-4">
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto px-0 py-1 text-current underline"
                    onClick={() => void navigate({ to: "/sign-in", search: forwardReturnUrl(returnUrl) })}
                  >
                    {t('signUp.signInLink')}
                  </Button>
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto px-0 py-1 text-current underline"
                    onClick={() => void navigate({ to: "/forgot-password" })}
                  >
                    {t('signIn.forgotPassword')}
                  </Button>
                </div>
              )}
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="signup-name">{t('signUp.name')}</Label>
          <div className="relative">
            <User aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              id="signup-name"
              type="text"
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              placeholder={t('signUp.namePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 pl-10"
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="signup-email">{t('signUp.email')}</Label>
          <div className="relative">
            <Mail aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder={t('signUp.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 pl-10"
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="signup-password">{t('signUp.password')}</Label>
          <div className="relative">
            <Lock aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              aria-describedby="signup-password-hint"
              placeholder={t('signUp.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 pr-12 pl-10"
              disabled={isSubmitting}
            />
            <PasswordVisibilityButton isVisible={showPassword} onToggle={() => setShowPassword(!showPassword)} />
          </div>
          <p id="signup-password-hint" className="text-xs text-muted-foreground">
            {t('signUp.passwordHint')}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm-password">{t('signUp.confirmPassword')}</Label>
          <div className="relative">
            <Lock aria-hidden="true" className="absolute top-3.5 left-3 size-4 text-muted-foreground" />
            <Input
              id="confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder={t('signUp.confirmPasswordPlaceholder')}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-11 pr-12 pl-10"
              disabled={isSubmitting}
            />
            <PasswordVisibilityButton isVisible={showConfirmPassword} onToggle={() => setShowConfirmPassword(!showConfirmPassword)} />
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Checkbox
            id="terms"
            checked={agreedToTerms}
            onCheckedChange={(checked) => setAgreedToTerms(checked as boolean)}
          />
          <label
            htmlFor="terms"
            className="-mt-0.5 cursor-pointer text-sm leading-5 text-muted-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
          >
            <Trans
              t={t}
              i18nKey="signUp.terms"
              components={{
                termsLink: <Link to="/terms" {...legalLinkProps} />,
                privacyLink: <Link to="/privacy" {...legalLinkProps} />,
              }}
            />
          </label>
        </div>

        {captcha.widget}

        <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
          {isSubmitting ? t('signUp.submitting') : t('signUp.submit')}
        </Button>
      </form>

      <div className="text-center text-sm">
        <span className="text-muted-foreground">{t('signUp.hasAccount')}{' '}</span>
        <Button
          variant="link"
          className="h-auto px-0 py-1"
          onClick={() => void navigate({ to: "/sign-in", search: forwardReturnUrl(returnUrl) })}
        >
          {t('signUp.signInLink')}
        </Button>
      </div>
    </AuthCard>
  );
}
