import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useId, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { getSubscription, toggleAutoRenew, cancelSubscription } from "../api-client";
import { getCancelledPlanEnd } from "../hooks/use-has-active-subscription";
import { CreditCard, Calendar, ArrowUpRight } from "lucide-react";
import { ErrorState } from "./error-state";
import { Alert, AlertDescription } from "./ui/alert";
import { Label } from "./ui/label";
import { Skeleton } from "./ui/skeleton";
import { Switch } from "./ui/switch";

export function SubscriptionStatusCard() {
  const { t, i18n } = useTranslation(['common', 'billing']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const autoRenewId = useId();

  const { data: subscription, isLoading, isError, isFetching, refetch } = useQuery({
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

  // One message serves both requests, so a failure left from an earlier action must go before a new one.
  // A request still under way is kept: resetting it would hide its failure.
  const clearErrors = () => {
    if (toggleMutation.isError) toggleMutation.reset();
    if (cancelMutation.isError) cancelMutation.reset();
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-5">
          <Skeleton className="h-24" />
        </CardContent>
      </Card>
    );
  }

  // Without this a failed request would tell a paying member they are on the free plan.
  if (isError && subscription === undefined) {
    return (
      <Card>
        <ErrorState
          title={t('billing:status.loadFailed')}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      </Card>
    );
  }

  if (!subscription) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard aria-hidden="true" className="size-5 text-muted-foreground" />
            {t('subscription.title')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{t('subscription.free')}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t('subscription.freeDesc')}</p>
          <Button size="sm" onClick={() => void navigate({ to: "/plans" })}>
            <ArrowUpRight aria-hidden="true" />
            {t('billing:plans.upgrade')}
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
            <CreditCard aria-hidden="true" className="size-5 text-muted-foreground" />
            {t('subscription.title')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="danger">{t('subscription.status.expired')}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t('subscription.expiredDesc')}</p>
          <Button size="sm" onClick={() => void navigate({ to: "/plans" })}>
            <ArrowUpRight aria-hidden="true" />
            {t('subscription.renew')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const statusVariantMap = {
    active: "success" as const,
    cancelled: "secondary" as const,
    expired: "danger" as const,
  };

  const statusVariant = statusVariantMap[subscription.status] ?? statusVariantMap.expired;
  const statusLabel = t(`subscription.status.${subscription.status}`);
  const endDate = new Date(subscription.endDate).toLocaleDateString(
    i18n.language.startsWith('en') ? 'en-US' : 'vi-VN',
    { year: "numeric", month: "long", day: "numeric" }
  );
  const isCancelledWithTimeLeft = getCancelledPlanEnd(subscription) !== null;
  const periodLabel = t(`subscription.period.${subscription.period}`);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard aria-hidden="true" className="size-5 text-muted-foreground" />
          {t('subscription.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">{t('subscription.premium')}</Badge>
          <Badge variant={statusVariant}>{statusLabel}</Badge>
          <span className="text-sm text-muted-foreground">{periodLabel}</span>
        </div>

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar aria-hidden="true" className="size-4 shrink-0" />
          <span>
            {t(isCancelledWithTimeLeft ? 'billing:plans.cancelledUntil' : 'subscription.expiresOn', { date: endDate })}
          </span>
        </div>

        {subscription.status === "active" && (
          <div className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
            <div className="min-w-0 space-y-1">
              <Label htmlFor={autoRenewId}>{t('subscription.autoRenew.label')}</Label>
              <p id={`${autoRenewId}-hint`} className="text-xs leading-4.5 text-muted-foreground">
                {subscription.autoRenew ? t('subscription.autoRenew.on') : t('subscription.autoRenew.off')}
              </p>
            </div>
            <Switch
              id={autoRenewId}
              aria-describedby={`${autoRenewId}-hint`}
              checked={subscription.autoRenew}
              onCheckedChange={(checked) => {
                clearErrors();
                toggleMutation.mutate(checked);
              }}
              disabled={toggleMutation.isPending}
            />
          </div>
        )}

        {(toggleMutation.isError || cancelMutation.isError) && (
          <Alert variant="destructive">
            <AlertDescription>
              {t(cancelMutation.isError ? 'billing:status.cancelFailed' : 'billing:status.updateFailed')}
            </AlertDescription>
          </Alert>
        )}

        {subscription.status === "active" && !showCancelConfirm && (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => {
              clearErrors();
              setShowCancelConfirm(true);
            }}
          >
            {t('subscription.cancel')}
          </Button>
        )}

        {showCancelConfirm && (
          <div className="rounded-lg border border-danger-soft-border bg-danger-soft p-4 space-y-3 text-danger-soft-foreground">
            <p className="text-sm font-medium">{t('subscription.confirmCancel.title')}</p>
            <p className="text-sm leading-5.5">
              {t('subscription.confirmCancel.desc', { date: endDate })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  clearErrors();
                  cancelMutation.mutate();
                }}
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? t('subscription.confirmCancel.cancelling') : t('subscription.confirmCancel.confirm')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  clearErrors();
                  setShowCancelConfirm(false);
                }}
              >
                {t('subscription.confirmCancel.keep')}
              </Button>
            </div>
          </div>
        )}

        {subscription.status === "cancelled" && !isCancelledWithTimeLeft && (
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
