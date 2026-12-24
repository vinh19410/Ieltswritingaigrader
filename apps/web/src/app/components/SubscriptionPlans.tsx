import { useId, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { useSubscription } from "../hooks/use-has-active-subscription";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Label } from "./ui/label";
import { Switch } from "./ui/switch";
import { cn } from "./ui/utils";

const { free, premium } = PRICING_TIERS;
const YEARLY_SAVING = premium.price * 12 - premium.annualPrice;
/** To the nearest thousand, as the page only says "about". */
const YEARLY_PRICE_PER_MONTH = Math.round(premium.annualPrice / 12 / 1000) * 1000;

const formatPrice = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;

export function SubscriptionPlans() {
  const { t, i18n } = useTranslation(["billing", "common"]);
  const [yearly, setYearly] = useState(false);
  const { data: subscription } = useSubscription();
  const isActive = subscription?.status === "active";
  const isCancelledWithTimeLeft =
    subscription?.status === "cancelled" && Date.parse(subscription.endDate) > Date.now();
  const hasPremium = isActive || isCancelledWithTimeLeft;
  const switchId = useId();

  return (
    <div className="mx-auto w-full max-w-[47.5rem] space-y-7">
      <header className="space-y-1.5 text-center">
        <h1 className="text-2xl leading-8 font-bold">{t("plans.title")}</h1>
        <p className="text-sm leading-5.5 text-muted-foreground">{t("plans.description")}</p>
      </header>

      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <span className={cn("text-sm font-medium", yearly && "text-muted-foreground")}>{t("plans.monthly")}</span>
        <Switch id={switchId} checked={yearly} onCheckedChange={setYearly} />
        <Label htmlFor={switchId} className={cn(!yearly && "text-muted-foreground")}>
          {t("plans.yearly")}
        </Label>
        <Badge variant="success">{t("plans.saving", { amount: formatPrice(YEARLY_SAVING) })}</Badge>
      </div>

      <div className="grid gap-4.5 md:grid-cols-2">
        <PlanCard
          name={t("common:subscription.free")}
          price={formatPrice(free.price)}
          note={t("plans.freeNote")}
          features={free.features}
        />
        <PlanCard
          featured
          name={premium.name}
          badge={hasPremium ? null : <Badge variant="brand">{t("plans.recommended")}</Badge>}
          price={formatPrice(yearly ? premium.annualPrice : premium.price)}
          period={t(yearly ? "plans.perYear" : "plans.perMonth")}
          note={
            yearly
              ? t("plans.approxPerMonth", { amount: formatPrice(YEARLY_PRICE_PER_MONTH) })
              : t("plans.orYearly", { amount: formatPrice(premium.annualPrice) })
          }
          features={premium.features}
          action={
            <div className="space-y-2.5">
              {hasPremium ? (
                <p className="flex h-11.5 items-center justify-center gap-2 rounded-lg border border-success-soft-border bg-success-soft text-sm font-semibold text-success-soft-foreground">
                  <Check aria-hidden="true" className="size-4" />
                  {t("plans.current")}
                </p>
              ) : null}
              {/* Paying adds to the time left only while the plan is active. For a cancelled plan it
                  would restart the period and lose the days already paid for, so none is offered. */}
              {isCancelledWithTimeLeft ? (
                <p className="text-center text-sm leading-5.5 text-muted-foreground">
                  {t("plans.cancelledUntil", {
                    date: new Date(subscription.endDate).toLocaleDateString(
                      i18n.language.startsWith("en") ? "en-US" : "vi-VN",
                      { year: "numeric", month: "long", day: "numeric" },
                    ),
                  })}
                </p>
              ) : (
                <Button asChild size="lg" variant={isActive ? "outline" : "default"} className="w-full">
                  <Link to="/checkout" search={{ tier: "premium", period: yearly ? "yearly" : "monthly" }}>
                    {t(isActive ? "plans.renew" : "plans.upgrade")}
                  </Link>
                </Button>
              )}
            </div>
          }
        />
      </div>

      <div className="space-y-2 text-center text-sm text-muted-foreground">
        <p>{t("plans.paymentMethod")}</p>
        <p>
          {t("plans.centers")}{" "}
          <a href="mailto:contact@writebuddy.io" className="font-medium text-primary underline-offset-4 hover:underline">
            {t("plans.contact")}
          </a>
        </p>
      </div>
    </div>
  );
}

function PlanCard({
  name,
  badge,
  price,
  period,
  note,
  features,
  action,
  featured = false,
}: {
  name: string;
  badge?: ReactNode;
  price: string;
  period?: string;
  note: string;
  features: readonly string[];
  action?: ReactNode;
  featured?: boolean;
}) {
  return (
    <Card
      role="group"
      aria-label={name}
      // On a phone the plan that can be bought comes first.
      className={cn("p-6", featured && "border-2 border-primary shadow-md max-md:order-first")}
    >
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-xl leading-7 font-bold">{name}</h2>
        {badge}
      </div>
      <div>
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-[2.125rem] leading-tight font-extrabold tracking-tight tabular-nums">{price}</span>
          {period ? <span className="text-sm text-muted-foreground">{period}</span> : null}
        </p>
        <p className="text-sm leading-5 text-muted-foreground">{note}</p>
      </div>
      {/* The feature names come from the shared price list, which is written in Vietnamese. */}
      <ul lang="vi" className="space-y-2.5 text-sm leading-5.5">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <Check aria-hidden="true" className="mt-0.75 size-4 shrink-0 text-success-soft-foreground" />
            {feature}
          </li>
        ))}
      </ul>
      {action ? <div className="mt-auto pt-2">{action}</div> : null}
    </Card>
  );
}
