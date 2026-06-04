import { createFileRoute } from "@tanstack/react-router";
import { UserProfile } from "@clerk/clerk-react";
import { UserSettingsForm } from "../../app/components/user-settings-form";

export const Route = createFileRoute("/_app/profile")({
  component: ProfileRoute,
});

function ProfileRoute() {
  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      <UserProfile
        routing="hash"
        appearance={{
          elements: {
            rootBox: "w-full",
            card: "shadow-none w-full",
          },
        }}
      />
      <UserSettingsForm />
    </div>
  );
}
