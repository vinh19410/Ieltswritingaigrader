import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { X, AlertTriangle } from "lucide-react";
import { Button } from "./ui/button";
import { getSubscription } from "../api-client";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";

const DISMISS_KEY = "renewal_banner_dismissed";

export function RenewalReminderBanner() {
  const { t, i18n } = useTranslation('common');
  const navigate = useNavigate();
  const paywallDisabled = usePaywallDisabled();
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(DISMISS_KEY) === "true",
  );

  const { data: subscription } = useQuery({
    queryKey: ["subscription"],
    queryFn: getSubscription,
  });

  if (paywallDisabled || dismissed || !subscription) return null;

  const endDate = new Date(subscription.endDate);
  const daysLeft = Math.ceil((endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

  if (subscription.status !== "active" || daysLeft > 3 || daysLeft < 0) return null;

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, "true");
    setDismissed(true);
  };

  const dateFormatted = endDate.toLocaleDateString(i18n.language === 'vi' ? 'vi-VN' : 'en-US', {
    month: "long",
    day: "numeric",
  });

  return (
    <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950">
      <AlertTriangle className="size-5 shrink-0 text-amber-600" />
      <p className="flex-1 text-sm text-amber-900 dark:text-amber-200">
        {t('renewal.expiringSoon', { days: daysLeft })} {dateFormatted}.
      </p>
      <Button
        size="sm"
        variant="outline"
        className="shrink-0"
        onClick={() => void navigate({
          to: "/checkout",
          search: { tier: "premium", period: subscription.period },
        })}
      >
        {t('renewal.renew')}
      </Button>
      <button
        type="button"
        onClick={handleDismiss}
        className="shrink-0 rounded p-1 text-amber-600 hover:bg-amber-100"
        aria-label="Dismiss"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
