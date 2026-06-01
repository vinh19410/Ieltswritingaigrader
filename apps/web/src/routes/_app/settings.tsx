import { createFileRoute } from "@tanstack/react-router";
import { UserSettingsForm } from "../../app/components/user-settings-form";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsRoute,
});

function SettingsRoute() {
  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Settings</h2>
        <p className="text-muted-foreground">Manage your preferences</p>
      </div>
      <UserSettingsForm />
    </div>
  );
}
