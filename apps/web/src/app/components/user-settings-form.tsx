import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { updateUserSettings } from "../api-client";
import { userSettingsQueryOptions } from "../server-state-query-options";
import { ErrorState } from "./error-state";
import { Card } from "./ui/card";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Skeleton } from "./ui/skeleton";
import { Switch } from "./ui/switch";

const NOT_SET = "null";
const BAND_VALUES = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

const toBand = (value: string) => (value === NOT_SET ? null : parseFloat(value));
const toSelectValue = (band: number | null | undefined) => (band != null ? String(band) : NOT_SET);

/** The user's saved settings, and a mutation that saves a change and says so in a toast. */
function useUserSettings() {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const query = useQuery(userSettingsQueryOptions());
  const mutation = useMutation({
    mutationFn: updateUserSettings,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["user-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["tracking", "progress"] });
      toast.success(t("settings.toast.saved"));
    },
    onError: () => {
      toast.error(t("settings.toast.error"));
    },
  });
  return { query, mutation };
}

/** Current and target band. Each choice is saved as soon as it is made. */
export function BandGoalSettings() {
  const { t } = useTranslation(["account", "common"]);
  const { query, mutation } = useUserSettings();
  const { data } = query;

  return (
    <SettingsCard
      query={query}
      title={t("account:goals.title")}
      description={t("account:goals.description")}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <BandSelect
          label={t("common:settings.currentBand")}
          value={toSelectValue(data?.currentBand)}
          disabled={mutation.isPending}
          onChange={(value) => mutation.mutate({ currentBand: toBand(value) })}
        />
        <BandSelect
          label={t("common:settings.targetBand")}
          value={toSelectValue(data?.targetBand)}
          disabled={mutation.isPending}
          onChange={(value) => mutation.mutate({ targetBand: toBand(value) })}
        />
      </div>
    </SettingsCard>
  );
}

/** Whether finished results are emailed. Saved as soon as it is switched. */
export function EmailGradingPdfSetting() {
  const { t } = useTranslation("common");
  const { query, mutation } = useUserSettings();
  const switchId = useId();
  const enabled = query.data?.emailGradingPdf ?? true;

  return (
    <SettingsCard
      query={query}
      title={t("settings.emailGradingPdf.title")}
      description={t("settings.emailGradingPdf.description")}
    >
      <div className="flex min-h-11 items-center gap-3">
        <Switch
          id={switchId}
          checked={enabled}
          onCheckedChange={(checked) => mutation.mutate({ emailGradingPdf: checked })}
          disabled={mutation.isPending}
          aria-label={t("settings.emailGradingPdf.title")}
        />
        <label htmlFor={switchId} className="text-sm text-muted-foreground">
          {enabled ? t("settings.emailGradingPdf.on") : t("settings.emailGradingPdf.off")}
        </label>
      </div>
    </SettingsCard>
  );
}

function BandSelect({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("common");
  const id = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NOT_SET}>{t("settings.notSet")}</SelectItem>
          {BAND_VALUES.map((band) => (
            <SelectItem key={band} value={String(band)}>
              {band.toFixed(1)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SettingsCard({
  query,
  title,
  description,
  children,
}: {
  query: ReturnType<typeof useUserSettings>["query"];
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("account");

  // Without this a failed request would show "not set" as if it were the saved value.
  if (query.isError && query.data === undefined) {
    return (
      <Card>
        <ErrorState
          title={t("loadFailed")}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      </Card>
    );
  }

  return (
    <Card className="gap-5 p-5">
      <div className="space-y-1">
        <h2 className="text-base leading-6 font-medium">{title}</h2>
        <p className="text-sm leading-5.5 text-muted-foreground">{description}</p>
      </div>
      {query.isLoading ? <Skeleton className="h-16" /> : children}
    </Card>
  );
}
