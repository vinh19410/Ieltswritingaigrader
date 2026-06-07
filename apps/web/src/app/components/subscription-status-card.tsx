import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { getSubscription, toggleAutoRenew, cancelSubscription } from "../api-client";
import { CreditCard, Calendar, ArrowUpRight } from "lucide-react";

export function SubscriptionStatusCard() {
  const { t, i18n } = useTranslation('common');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const { data: subscription, isLoading } = useQuery({
    queryKey: ["subscription"],
    queryFn: getSubscription,
  });

  const toggleMutation = useMutation({
    mutationFn: (autoRenew: boolean) => toggleAutoRenew(autoRenew),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["subscription"] }),
  });

  const cancelMutation = useMutation({
    mutationFn: cancelSubscription,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["subscription"] });
      setShowCancelConfirm(false);
    },
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="h-24 animate-pulse rounded bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (!subscription) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="size-5" />
            {t('subscription.title')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{t('subscription.free')}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t('subscription.freeDesc')}</p>
          <Button size="sm" onClick={() => void navigate({ to: "/plans" })}>
            <ArrowUpRight className="size-4 mr-1" />
            {t('subscription.upgrade')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (subscription.status === "expired") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="size-5" />
            {t('subscription.title')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="destructive">{t('subscription.status.expired')}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t('subscription.expiredDesc')}</p>
          <Button size="sm" onClick={() => void navigate({ to: "/plans" })}>
            <ArrowUpRight className="size-4 mr-1" />
            {t('subscription.renew')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const statusVariantMap = {
    active: "default" as const,
    cancelled: "secondary" as const,
    expired: "destructive" as const,
  };

  const statusVariant = statusVariantMap[subscription.status] ?? statusVariantMap.expired;
  const statusLabel = t(`subscription.status.${subscription.status}`);
  const endDate = new Date(subscription.endDate).toLocaleDateString(
    i18n.language === 'vi' ? 'vi-VN' : 'en-US',
    { year: "numeric", month: "long", day: "numeric" }
  );
  const periodLabel = t(`subscription.period.${subscription.period}`);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="size-5" />
          {t('subscription.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge>{t('subscription.premium')}</Badge>
          <Badge variant={statusVariant}>{statusLabel}</Badge>
          <span className="text-sm text-muted-foreground">• {periodLabel}</span>
        </div>

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar className="size-4" />
          <span>{t('subscription.expiresOn', { date: endDate })}</span>
        </div>

        {subscription.status === "active" && (
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">{t('subscription.autoRenew.label')}</p>
              <p className="text-xs text-muted-foreground">
                {subscription.autoRenew ? t('subscription.autoRenew.on') : t('subscription.autoRenew.off')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={subscription.autoRenew}
              onClick={() => toggleMutation.mutate(!subscription.autoRenew)}
              disabled={toggleMutation.isPending}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${subscription.autoRenew ? "bg-primary" : "bg-muted"}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${subscription.autoRenew ? "translate-x-6" : "translate-x-1"}`}
              />
            </button>
          </div>
        )}

        {subscription.status === "active" && !showCancelConfirm && (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setShowCancelConfirm(true)}
          >
            {t('subscription.cancel')}
          </Button>
        )}

        {showCancelConfirm && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 space-y-3">
            <p className="text-sm font-medium">{t('subscription.confirmCancel.title')}</p>
            <p className="text-xs text-muted-foreground">
              {t('subscription.confirmCancel.desc', { date: endDate })}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? t('subscription.confirmCancel.cancelling') : t('subscription.confirmCancel.confirm')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowCancelConfirm(false)}
              >
                {t('subscription.confirmCancel.keep')}
              </Button>
            </div>
          </div>
        )}

        {subscription.status === "cancelled" && (
          <Button
            size="sm"
            onClick={() => void navigate({
              to: "/checkout",
              search: { tier: "premium", period: subscription.period },
            })}
          >
            {t('subscription.renew')}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
