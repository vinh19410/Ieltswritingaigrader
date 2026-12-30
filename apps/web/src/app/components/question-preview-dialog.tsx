import { useRef, useState } from "react";
import { ImageOff, MonitorSmartphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getTaskLabel, getTypeLabel } from "@writebuddy/contracts";
import { buildMediaUrl } from "../lib/media-url";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { cn } from "./ui/utils";
import type { WritingQuestion } from "./writing-questions";

/** The question's picture, or a labelled gap when it fails to load. The question text stays either way. */
export function QuestionImage({
  src,
  title,
  className,
}: {
  src: string;
  title: string;
  className?: string;
}) {
  const { t } = useTranslation("questions");
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === src) {
    return (
      <span
        className={cn(
          "flex min-h-32 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-muted p-3 text-center text-xs text-muted-foreground",
          className,
        )}
      >
        <ImageOff className="size-5" aria-hidden="true" />
        {t("card.imageMissing")}
      </span>
    );
  }

  // Charts are drawn on white, so the frame stays white in dark mode.
  return (
    <img
      src={buildMediaUrl(src, "full") ?? src}
      alt={t("card.imageAlt", { title })}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className={cn("w-full rounded-lg border bg-white", className)}
    />
  );
}

/** The whole question, for screens that can read it but are too small to write on. */
export function QuestionPreviewDialog({
  question,
  open,
  onOpenChange,
}: {
  question: WritingQuestion | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("questions");
  // The cards open this without a DialogTrigger, so the dialog has nothing to hand focus back to.
  const openerRef = useRef<HTMLElement | null>(null);

  return (
    <Dialog open={open && question !== null} onOpenChange={onOpenChange}>
      {question ? (
        <DialogContent
          onOpenAutoFocus={() => {
            openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            openerRef.current?.focus({ preventScroll: true });
          }}
        >
          <DialogHeader>
            <div className="flex flex-wrap gap-2">
              <Badge variant="brand">{getTaskLabel(question.task)}</Badge>
              <Badge variant="outline">{getTypeLabel(question.type)}</Badge>
            </div>
            <DialogTitle lang="en" className="leading-6">{question.title}</DialogTitle>
          </DialogHeader>
          <DialogDescription lang="en" className="text-[0.9375rem] leading-6.5 whitespace-pre-line text-foreground">
            {question.prompt}
          </DialogDescription>
          {question.task === "task1" && question.imageUrl ? (
            <QuestionImage src={question.imageUrl} title={question.title} className="object-contain" />
          ) : null}
          <Alert variant="info">
            <MonitorSmartphone aria-hidden="true" />
            <AlertDescription>{t("openOnLargerScreen")}</AlertDescription>
          </Alert>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
