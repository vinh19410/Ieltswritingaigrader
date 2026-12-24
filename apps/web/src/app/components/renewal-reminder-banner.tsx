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
  const { t, i18n } = useTranslation(['common', 'shell']);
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
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-warning-soft-border bg-warning-soft px-4 py-3 text-warning-soft-foreground"
    >
      <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 basis-48 text-sm">
        {t('renewal.expiringSoon', { count: daysLeft })} {dateFormatted}.
      </p>
      <Button
        size="sm"
        variant="outline"
        onClick={() => void navigate({
          to: "/checkout",
          search: { tier: "premium", period: subscription.period },
        })}
      >
        {t('renewal.renew')}
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8 hover:bg-warning-soft-border/60 hover:text-current"
        onClick={handleDismiss}
        aria-label={t('shell:close')}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
