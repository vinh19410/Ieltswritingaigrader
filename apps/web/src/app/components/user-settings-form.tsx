import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { updateUserSettings } from "../api-client";
import { userSettingsQueryOptions } from "../server-state-query-options";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Switch } from "./ui/switch";
import { Loader2 } from "lucide-react";

const BAND_VALUES = ["null", "4", "4.5", "5", "5.5", "6", "6.5", "7", "7.5", "8", "8.5", "9"];
const BAND_LABELS: Record<string, string> = {
  "null": "Not set",
  "4": "4.0", "4.5": "4.5", "5": "5.0", "5.5": "5.5",
  "6": "6.0", "6.5": "6.5", "7": "7.0", "7.5": "7.5",
  "8": "8.0", "8.5": "8.5", "9": "9.0",
};

export function UserSettingsForm() {
  const { t } = useTranslation('common');
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(userSettingsQueryOptions());

  const mutation = useMutation({
    mutationFn: updateUserSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-settings'] });
      queryClient.invalidateQueries({ queryKey: ['tracking', 'progress'] });
      toast.success(t('settings.toast.saved'));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t('settings.toast.error'));
    },
  });

  const handleTargetChange = (value: string) => {
    const targetBand = value === "null" ? null : parseFloat(value);
    mutation.mutate({ targetBand });
  };

  const handleCurrentChange = (value: string) => {
    const currentBand = value === "null" ? null : parseFloat(value);
    mutation.mutate({ currentBand });
  };

  const handleEmailGradingPdfChange = (checked: boolean) => {
    mutation.mutate({ emailGradingPdf: checked, emailGradingPdfPromptSeen: true });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const targetValue = data?.targetBand != null ? String(data.targetBand) : "null";
  const currentValue = data?.currentBand != null ? String(data.currentBand) : "null";

  const bandOptions = BAND_VALUES.map(v => ({
    value: v,
    label: v === "null" ? t('settings.notSet') : BAND_LABELS[v],
  }));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.currentBand')}</CardTitle>
          <CardDescription>{t('settings.currentBandDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={currentValue} onValueChange={handleCurrentChange} disabled={mutation.isPending}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder={t('settings.selectCurrentBand')} />
            </SelectTrigger>
            <SelectContent>
              {bandOptions.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.targetBand')}</CardTitle>
          <CardDescription>{t('settings.targetBandDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={targetValue} onValueChange={handleTargetChange} disabled={mutation.isPending}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder={t('settings.selectTargetBand')} />
            </SelectTrigger>
            <SelectContent>
              {bandOptions.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.emailGradingPdf.title')}</CardTitle>
          <CardDescription>{t('settings.emailGradingPdf.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <Switch
              checked={data?.emailGradingPdf ?? false}
              onCheckedChange={handleEmailGradingPdfChange}
              disabled={mutation.isPending}
              aria-label={t('settings.emailGradingPdf.title')}
            />
            <span className="text-sm text-muted-foreground">
              {(data?.emailGradingPdf ?? false) ? t('settings.emailGradingPdf.on') : t('settings.emailGradingPdf.off')}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
