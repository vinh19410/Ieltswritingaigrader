import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { updateSubmissionShareState } from "../api-client";
import { submissionShareStateQueryOptions } from "../server-state-query-options";
import {
  buildAbsoluteShareUrl,
  shouldShowOpenSharedSubmissionAction,
} from "./share-url-helpers";
import { Alert, AlertDescription } from "./ui/alert";
import { Button, buttonVariants } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Switch } from "./ui/switch";
import { Input } from "./ui/input";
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
  const { t } = useTranslation(["common", "results"]);
  const reactId = useId();
  const enabledFieldId = `${reactId}-share-enabled`;
  const urlFieldId = `${reactId}-share-url`;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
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
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 1500);
    } catch {
      // Clipboard access can be denied; the link can still be copied by hand.
      setCopyState("failed");
      // Focusing the field selects its text.
      document.getElementById(urlFieldId)?.focus();
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setCopyState("idle");
      }}
    >
      {/* Styled directly: `Button` takes no ref, and the dialog needs one to give focus back. */}
      <DialogTrigger
        className={cn(buttonVariants({ variant: triggerVariant }), "w-full sm:flex-1", triggerClassName)}
      >
        <Share2 aria-hidden="true" />
        <span>{t("share.button")}</span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("share.title")}</DialogTitle>
          <DialogDescription>{t("share.description")}</DialogDescription>
        </DialogHeader>

        {isError ? (
          <Alert variant="destructive">
            <AlertDescription className="gap-2.5">
              <p>{t("results:share.loadFailed")}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                {t("results:share.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor={enabledFieldId}>{t("share.enabled")}</Label>
              <p id={`${enabledFieldId}-hint`} className="text-xs leading-4.5 text-muted-foreground">
                {t("share.enabledHint")}
              </p>
            </div>
            <Switch
              id={enabledFieldId}
              aria-describedby={`${enabledFieldId}-hint`}
              checked={Boolean(data?.enabled)}
              disabled={isLoading || mutation.isPending}
              onCheckedChange={(checked) => mutation.mutate(checked)}
            />
          </div>
        )}

        {mutation.isError && (
          <Alert variant="destructive">
            <AlertDescription>{t("share.error")}</AlertDescription>
          </Alert>
        )}

        {showOpenSharedPage && shareUrl && (
          <div className="space-y-2.5">
            <Label htmlFor={urlFieldId}>{t("share.link")}</Label>
            {/* Link and actions are stacked: side by side they overflow the dialog when labels are long. */}
            <Input
              id={urlFieldId}
              readOnly
              value={shareUrl}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button type="button" className="w-full" onClick={() => void handleCopy()}>
              {copyState === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              <span aria-live="polite">
                {copyState === "copied" ? t("share.copied") : t("share.copy")}
              </span>
            </Button>
            {copyState === "failed" && (
              <p role="alert" className="text-[0.8125rem] leading-5 text-danger-soft-foreground">
                {t("results:share.copyFailed")}
              </p>
            )}
            <Button asChild variant="outline" className="w-full">
              <a href={shareUrl}>
                <ExternalLink aria-hidden="true" />
                {t("share.openSharedPage")}
              </a>
            </Button>
            <p className="text-xs leading-4.5 text-muted-foreground">{t("share.privacyNote")}</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
