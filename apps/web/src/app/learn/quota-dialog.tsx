import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PRICING_TIERS, type LearnDraft } from "@writebuddy/contracts";
import { useRemainingGradings } from "../components/app-sidebar-menu";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { getPlanFeatures } from "../plan-feature-copy";

const formatPrice = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;

/** Out of gradings: wait until they come back, or, for those the free plan limits, upgrade. */
export function QuotaDialog({ isOpen, onClose, resetAt, drafts }: {
  isOpen: boolean;
  onClose: () => void;
  resetAt: string | null;
  drafts: readonly LearnDraft[];
}) {
  const { t, i18n } = useTranslation(["learn", "billing"]);
  const canUpgrade = useRemainingGradings() !== null;
  const first = drafts[0];
  const last = drafts.at(-1);
  const isRising = first && last && last.overallBand > first.overallBand;
  const resetTime = resetAt && !Number.isNaN(Date.parse(resetAt))
    ? new Date(resetAt).toLocaleString(i18n.language, { dateStyle: "short", timeStyle: "short" })
    : null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className={canUpgrade ? "sm:max-w-2xl" : undefined}>
        <DialogHeader>
          <DialogTitle>{t("learn:quota.title")}</DialogTitle>
          <DialogDescription>
            {isRising
              ? t("learn:quota.rising", { first: first.overallBand.toFixed(1), last: last.overallBand.toFixed(1) })
              : null}{" "}
            {t("learn:quota.saved")} {resetTime ? t("learn:quota.reset", { time: resetTime }) : null}
          </DialogDescription>
        </DialogHeader>
        {canUpgrade ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="flex flex-col rounded-xl border p-5">
              <h3 className="font-semibold">{t("learn:quota.wait")}</h3>
              <p className="my-1 text-2xl font-bold">{formatPrice(PRICING_TIERS.free.price)}</p>
              <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
                {(t("learn:quota.waitPoints", { returnObjects: true, count: PRICING_TIERS.free.dailyGradingLimit }) as string[])
                  .map((point) => <li key={point}>{point}</li>)}
              </ul>
              <Button type="button" variant="outline" className="mt-auto" onClick={onClose}>{t("learn:quota.waitAction")}</Button>
            </section>
            <section className="flex flex-col rounded-xl border-2 border-primary p-5">
              <h3 className="font-semibold">{PRICING_TIERS.premium.name}</h3>
              <p className="my-1 text-2xl font-bold">
                {formatPrice(PRICING_TIERS.premium.price)}{" "}
                <span className="text-sm font-normal text-muted-foreground">{t("billing:plans.perMonth")}</span>
              </p>
              <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
                {getPlanFeatures("premium", t).map((feature) => <li key={feature}>{feature}</li>)}
              </ul>
              <Button asChild className="mt-auto"><Link to="/plans">{t("learn:quota.upgrade")}</Link></Button>
            </section>
          </div>
        ) : (
          <Button type="button" onClick={onClose}>{t("learn:quota.waitAction")}</Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
