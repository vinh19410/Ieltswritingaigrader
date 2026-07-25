import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { updateUserSettings } from "../api-client";
import { shouldShowAutoEmailPrompt } from "./grading-auto-email-visibility";
import { Button } from "./ui/button";

interface GradingAutoEmailPromptProps {
  submissionId: string | undefined;
  readOnly?: boolean;
  isSignedIn?: boolean;
  hasExportableContent: boolean;
  promptSeen: boolean | undefined;
}

/** One-time "Enable auto-email" nudge shown on the first exportable grading result. */
export function GradingAutoEmailPrompt(props: GradingAutoEmailPromptProps) {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: updateUserSettings,
    onSuccess: (updated) => {
      queryClient.setQueryData(["user-settings"], updated);
    },
  });

  const visible = shouldShowAutoEmailPrompt({
    readOnly: props.readOnly,
    isSignedIn: props.isSignedIn,
    hasExportableContent: props.hasExportableContent,
    submissionId: props.submissionId,
    promptSeen: props.promptSeen,
  });

  if (!visible) return null;

  const handleEnable = () => {
    mutation.mutate({ emailGradingPdf: true, emailGradingPdfPromptSeen: true });
    toast.success(t("grading.autoEmailPrompt.enabledToast"));
  };

  const handleDismiss = () => {
    mutation.mutate({ emailGradingPdfPromptSeen: true });
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 px-4 py-3 text-sm">
      <div className="flex items-center gap-2">
        <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span>{t("grading.autoEmailPrompt.message")}</span>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={handleEnable} disabled={mutation.isPending}>
          {t("grading.autoEmailPrompt.enable")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={handleDismiss} disabled={mutation.isPending}>
          {t("grading.autoEmailPrompt.notNow")}
        </Button>
      </div>
    </div>
  );
}
