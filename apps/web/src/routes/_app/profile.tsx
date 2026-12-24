import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CustomProfileForm } from "../../app/components/custom-profile-form";
import { PageHeader } from "../../app/components/page-header";
import { SubscriptionPaymentHistory } from "../../app/components/subscription-payment-history";
import { SubscriptionStatusCard } from "../../app/components/subscription-status-card";
import { BandGoalSettings, EmailGradingPdfSetting } from "../../app/components/user-settings-form";

export const Route = createFileRoute("/_app/profile")({
  component: ProfileRoute,
});

function ProfileRoute() {
  const { t } = useTranslation("account");

  return (
    <div className="mx-auto w-full max-w-190 space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <CustomProfileForm />
      <BandGoalSettings />
      <SubscriptionStatusCard />
      <SubscriptionPaymentHistory />
      <EmailGradingPdfSetting />
    </div>
  );
}
