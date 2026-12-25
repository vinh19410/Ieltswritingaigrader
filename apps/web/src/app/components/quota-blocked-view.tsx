import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { StateIcon, StatePanel } from "./empty-state";
import { Button } from "./ui/button";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { formatQuotaReset } from "../quota-reset-format";

interface QuotaBlockedViewProps {
  resetAt: string;
}

export function QuotaBlockedView({ resetAt }: QuotaBlockedViewProps) {
  const { t, i18n } = useTranslation(['common', 'studio']);
  const { time: resetTime, date: resetDate } = formatQuotaReset(resetAt, i18n.language);
  const hasActiveSub = useHasActiveSubscription();
  const paywallDisabled = usePaywallDisabled();

  if (paywallDisabled) return null;

  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <StatePanel
        visual={
          <StateIcon>
            <Lock />
          </StateIcon>
        }
        title={t('quota.blocked.title')}
        description={
          <>
            {t('quota.blocked.desc', { limit: 3 })}{" "}
            {t('studio:quota.nextAt', { when: `${resetTime} ${resetDate}`.trim() })}
          </>
        }
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            {!hasActiveSub && (
              <Button asChild>
                <Link to="/plans">{t('quota.blocked.upgradeCta')}</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/questions">{t('actions.back')}</Link>
            </Button>
          </div>
        }
      />
    </div>
  );
}
