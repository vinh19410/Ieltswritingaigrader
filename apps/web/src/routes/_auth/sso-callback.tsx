import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { authErrorMessageKey } from "../../app/auth/auth-error-message";
import { completeGoogleSignIn } from "../../app/auth/google-sign-in";
import { Alert, AlertDescription } from "../../app/components/ui/alert";
import { Button } from "../../app/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../app/components/ui/card";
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
      <div role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        {t("ssoCallback.signingIn")}
      </div>
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-1 text-center">
        <div className="flex justify-center mb-4">
          <WriteBuddyIcon size={64} />
        </div>
        <CardTitle className="text-2xl">{t("ssoCallback.failedTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert variant="destructive">
          <AlertDescription>{t(authErrorMessageKey(errorCode, "ssoCallback.failed"))}</AlertDescription>
        </Alert>
        {errorCode === "account_not_linked" ? (
          <Button className="w-full" size="lg" onClick={() => void navigate({ to: "/forgot-password" })}>
            {t("ssoCallback.resetPassword")}
          </Button>
        ) : null}
        <div className="text-center text-sm">
          <Button variant="link" className="px-0 h-auto" onClick={() => void navigate({ to: "/sign-in" })}>
            {t("ssoCallback.backToSignIn")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
