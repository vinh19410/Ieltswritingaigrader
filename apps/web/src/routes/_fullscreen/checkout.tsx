import { useState, useEffect, useCallback } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { createOrder, cancelOrder, getOrderStatus, getAuthHeaders, getOrderStreamUrl } from "../../app/api-client";
import { watchCheckoutOrder } from "../../app/checkout-order-stream";
import { CheckoutQrDisplay } from "../../app/components/checkout-qr-display";
import { CheckoutCountdownTimer } from "../../app/components/checkout-countdown-timer";
import { CheckoutSuccessView } from "../../app/components/checkout-success-view";
import { Button } from "../../app/components/ui/button";
import { ErrorState } from "../../app/components/error-state";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { OrderPeriod, CreateOrderResponse } from "@writebuddy/contracts";

interface CheckoutSearch {
  tier: string;
  period: string;
}

export const Route = createFileRoute("/_fullscreen/checkout")({
  validateSearch: (search: Record<string, unknown>): CheckoutSearch => ({
    tier: (search.tier as string) || "premium",
    period: (search.period as string) || "monthly",
  }),
  component: CheckoutPage,
});

type CheckoutState = "loading" | "qr_displayed" | "confirmed" | "expired" | "error";

function CheckoutPage() {
  const { t } = useTranslation("billing");
  const { tier, period } = Route.useSearch();
  const navigate = useNavigate();
  const [state, setState] = useState<CheckoutState>("loading");
  const [order, setOrder] = useState<CreateOrderResponse | null>(null);
  const [orderKey, setOrderKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function initOrder() {
      try {
        const result = await createOrder({ tier: tier as 'premium', period: period as OrderPeriod });
        if (!cancelled) {
          setOrder(result);
          setState("qr_displayed");
        }
      } catch {
        if (!cancelled) {
          setState("error");
        }
      }
    }

    initOrder();
    return () => { cancelled = true; };
  }, [tier, period, orderKey]);

  useEffect(() => {
    if (!order) return;

    const controller = new AbortController();
    void watchCheckoutOrder({
      orderId: order.orderId,
      expiresAt: order.expiresAt,
      streamUrl: getOrderStreamUrl(order.orderId),
      getAuthHeaders,
      getOrderStatus,
      onConfirmed: () => setState("confirmed"),
      onExpired: () => setState((prev) => (prev === "confirmed" ? prev : "expired")),
      signal: controller.signal,
    });

    return () => {
      controller.abort();
    };
  }, [order]);

  const handleCancel = useCallback(async () => {
    if (!order) return;
    try {
      await cancelOrder(order.orderId);
    } catch { /* ignore */ }
    void navigate({ to: "/plans" });
  }, [order, navigate]);

  const handleExpired = useCallback(() => {
    setState((prev) => (prev === "confirmed" ? prev : "expired"));
  }, []);

  const createNewOrder = () => {
    setState("loading");
    setOrder(null);
    setOrderKey((k) => k + 1);
  };

  if (state === "confirmed") {
    return <CheckoutSuccessView />;
  }

  if (state === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-4">
        <ErrorState
          headingLevel={1}
          title={t("checkout.error.title")}
          description={t("checkout.error.description")}
          onRetry={createNewOrder}
          className="pb-3"
        />
        <Button asChild variant="link">
          <Link to="/plans">{t("checkout.backToPlans")}</Link>
        </Button>
      </div>
    );
  }

  if (state === "loading" || !order) {
    return (
      <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
        <Loader2 aria-hidden="true" className="size-8 animate-spin" />
        {t("checkout.creating")}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[30rem] flex-col items-center gap-4 px-4 py-6 sm:py-8">
      <header className="space-y-1 text-center">
        <h1 className="text-2xl leading-8 font-bold">{t("checkout.title")}</h1>
        <p className="text-sm leading-5.5 text-muted-foreground">
          {t(period === "yearly" ? "checkout.planYearly" : "checkout.planMonthly")}
        </p>
      </header>

      {state !== "expired" && (
        <CheckoutCountdownTimer
          expiresAt={order.expiresAt}
          onExpired={handleExpired}
        />
      )}

      <CheckoutQrDisplay
        qrUrl={order.qrUrl}
        orderCode={order.orderCode}
        amount={order.amount}
        expired={state === "expired"}
        onNewOrder={createNewOrder}
      />

      {state === "qr_displayed" && (
        <Button variant="ghost" onClick={handleCancel} className="text-muted-foreground">
          {t("checkout.cancel")}
        </Button>
      )}
    </div>
  );
}
