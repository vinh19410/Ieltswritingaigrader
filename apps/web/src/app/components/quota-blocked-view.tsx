import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";

interface QuotaBlockedViewProps {
  resetAt: string;
}

export function QuotaBlockedView({ resetAt }: QuotaBlockedViewProps) {
  const { t, i18n } = useTranslation('common');
  const resetTime = formatResetTime(resetAt, i18n.language);
  const resetDate = formatResetDate(resetAt, i18n.language);
  const hasActiveSub = useHasActiveSubscription();
  const paywallDisabled = usePaywallDisabled();

  if (paywallDisabled) return null;

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-muted">
          <Lock className="size-8 text-muted-foreground" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-semibold">{t('quota.blocked.title')}</h2>
          <p className="text-muted-foreground">
            {t('quota.blocked.desc', { limit: 3 })}{" "}
            <span className="font-medium">{resetTime}</span>{" "}
            <span className="font-medium">{resetDate}</span>.
          </p>
        </div>

        <div className="flex flex-col items-center gap-3">
          {!hasActiveSub && (
            <Button asChild size="lg">
              <Link to="/plans">{t('quota.blocked.upgradeCta')}</Link>
            </Button>
          )}
          <Link
            to="/questions"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← {t('actions.back')}
          </Link>
        </div>
      </div>
    </div>
  );
}

function formatResetTime(resetAt: string, lang: string): string {
  if (!resetAt) return "00:00";
  const date = new Date(resetAt);
  if (isNaN(date.getTime())) return "00:00";
  return date.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

function formatResetDate(resetAt: string, lang: string): string {
  if (!resetAt) return "";
  const date = new Date(resetAt);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
