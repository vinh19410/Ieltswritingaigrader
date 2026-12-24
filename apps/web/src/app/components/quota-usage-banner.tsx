import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { QuotaInfo } from "../api-client";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";

interface QuotaUsageBannerProps {
  quota: QuotaInfo;
}

export function QuotaUsageBanner({ quota }: QuotaUsageBannerProps) {
  const { t, i18n } = useTranslation('common');
  const { remaining, total, resetAt } = quota;
  const hasActiveSub = useHasActiveSubscription();
  const paywallDisabled = usePaywallDisabled();

  if (paywallDisabled) return null;
  if (hasActiveSub) return null;

  if (remaining > 1) {
    return (
      // Plenty left: background information, so it is never announced on its own.
      <Alert variant="info" role="note">
        <Info aria-hidden="true" />
        <AlertDescription>
          {t('quota.banner.remaining', { remaining, total })}
        </AlertDescription>
      </Alert>
    );
  }

  if (remaining === 1) {
    return (
      // Still usable: announced politely.
      <Alert variant="warning" role="status">
        <AlertTriangle aria-hidden="true" />
        <AlertDescription>
          {t('quota.banner.remaining', { remaining, total })} {t('quota.banner.upgrade')}
        </AlertDescription>
      </Alert>
    );
  }

  const resetTime = formatResetTime(resetAt, i18n.language);

  return (
    // Blocks the next submission: announced at once.
    <Alert variant="destructive" role="alert">
      <AlertCircle aria-hidden="true" />
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">{t('quota.blocked.title')}</p>
          <p>{t('quota.blocked.resetNote')} {resetTime}</p>
        </div>
        <Button asChild size="sm" className="w-fit">
          <Link to="/plans">{t('quota.blocked.upgradeCta')}</Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function formatResetTime(resetAt: string, lang: string): string {
  if (!resetAt) return "00:00";
  const date = new Date(resetAt);
  return date.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
