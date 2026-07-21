import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Share2 } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { updateSubmissionShareState } from "../api-client";
import { submissionShareStateQueryOptions } from "../server-state-query-options";
import {
  buildAbsoluteShareUrl,
  shouldShowOpenSharedSubmissionAction,
} from "./share-url-helpers";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Switch } from "./ui/switch";
import { Label } from "./ui/label";
import { cn } from "./ui/utils";

type ShareTriggerVariant = "outline" | "default";

export function ShareSubmissionDialog({
  submissionId,
  triggerVariant = "outline",
  triggerClassName,
}: {
  submissionId: string;
  /** Visual weight of the Share trigger. Bottom CTA keeps outline; top bar uses default. */
  triggerVariant?: ShareTriggerVariant;
  triggerClassName?: string;
}) {
  const { t } = useTranslation("common");
  const reactId = useId();
  const enabledFieldId = `${reactId}-share-enabled`;
  const urlFieldId = `${reactId}-share-url`;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data, isLoading } = useQuery({
    ...submissionShareStateQueryOptions(submissionId),
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: (enabled: boolean) => updateSubmissionShareState(submissionId, enabled),
    onSuccess: (state) => {
      queryClient.setQueryData(["submission-share", submissionId], state);
    },
  });

  const showOpenSharedPage = shouldShowOpenSharedSubmissionAction({
    enabled: data?.enabled,
    shareToken: data?.shareToken,
  });
  const shareUrl = showOpenSharedPage && data?.shareToken
    ? buildAbsoluteShareUrl(data.shareToken)
    : "";

  async function handleCopy() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // fallback: select input
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant={triggerVariant}
          className={cn("w-full sm:flex-1", triggerClassName)}
        >
          <Share2 className="mr-2 h-4 w-4" />
          {t("share.button")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("share.title")}</DialogTitle>
          <DialogDescription>{t("share.description")}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 rounded-md border p-3">
          <div className="min-w-0 flex-1 space-y-1">
            <Label htmlFor={enabledFieldId}>{t("share.enabled")}</Label>
            <p className="text-xs text-muted-foreground">{t("share.enabledHint")}</p>
          </div>
          <Switch
            id={enabledFieldId}
            className="shrink-0"
            checked={Boolean(data?.enabled)}
            disabled={isLoading || mutation.isPending}
            onCheckedChange={(checked) => mutation.mutate(checked)}
          />
        </div>

        {showOpenSharedPage && shareUrl && (
          <div className="space-y-2">
            <Label htmlFor={urlFieldId}>{t("share.link")}</Label>
            {/*
              Stack URL and actions vertically. A single sm:flex-row with
              shrink-0 action buttons overflows sm:max-w-md when labels are long
              (e.g. Vietnamese "Mở trang chia sẻ"). Full-width stacked actions
              stay inside the dialog for any locale length.
            */}
            <input
              id={urlFieldId}
              readOnly
              value={shareUrl}
              className="w-full min-w-0 rounded-md border bg-muted/40 px-3 py-2 text-sm"
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => void handleCopy()}
              >
                <Copy className="mr-2 h-4 w-4" />
                {copied ? t("share.copied") : t("share.copy")}
              </Button>
              <Button asChild variant="outline" className="w-full">
                <a href={shareUrl}>
                  <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
                  {t("share.openSharedPage")}
                </a>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t("share.privacyNote")}</p>
          </div>
        )}

        {mutation.isError && (
          <p className="text-sm text-destructive">{t("share.error")}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
