import { createFileRoute } from "@tanstack/react-router";
import { CustomProfileForm } from "../../app/components/custom-profile-form";
import { UserSettingsForm } from "../../app/components/user-settings-form";
import { SubscriptionStatusCard } from "../../app/components/subscription-status-card";
import { SubscriptionPaymentHistory } from "../../app/components/subscription-payment-history";

export const Route = createFileRoute("/_app/profile")({
  component: ProfileRoute,
});

function ProfileRoute() {
  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      <CustomProfileForm />
      <SubscriptionStatusCard />
      <SubscriptionPaymentHistory />
      <UserSettingsForm />
    </div>
  );
}
