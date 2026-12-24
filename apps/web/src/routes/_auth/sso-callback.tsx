import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { authErrorMessageKey } from "../../app/auth/auth-error-message";
import { completeGoogleSignIn } from "../../app/auth/google-sign-in";
import { AuthCard } from "../../app/components/auth/auth-form-parts";
import { Alert, AlertDescription } from "../../app/components/ui/alert";
import { Button } from "../../app/components/ui/button";
import { WriteBuddyIcon } from "../../app/components/writebuddy-logo";

export const Route = createFileRoute("/_auth/sso-callback")({
  component: SSOCallbackRoute,
});

function SSOCallbackRoute() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void completeGoogleSignIn().then((outcome) => {
      if (!isCurrent) return;
      if (outcome.ok) void navigate({ href: outcome.returnUrl, replace: true });
      else setErrorCode(outcome.errorCode);
    });
    return () => {
      isCurrent = false;
    };
  }, [navigate]);

  if (errorCode === null) {
    return (
      <div role="status" className="flex flex-col items-center gap-5 text-center text-sm text-muted-foreground">
        <WriteBuddyIcon size={48} />
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        {t("ssoCallback.signingIn")}
      </div>
    );
  }

  return (
    <AuthCard title={t("ssoCallback.failedTitle")}>
      <Alert variant="destructive">
        <AlertDescription>{t(authErrorMessageKey(errorCode, "ssoCallback.failed"))}</AlertDescription>
      </Alert>
      {errorCode === "account_not_linked" ? (
        <Button className="w-full" size="lg" onClick={() => void navigate({ to: "/forgot-password" })}>
          {t("ssoCallback.resetPassword")}
        </Button>
      ) : null}
      <div className="text-center text-sm">
        <Button variant="link" className="h-auto px-0 py-1" onClick={() => void navigate({ to: "/sign-in" })}>
          {t("ssoCallback.backToSignIn")}
        </Button>
      </div>
    </AuthCard>
  );
}
