import { useMutation } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import type { FeedbackType } from "@writebuddy/contracts";
import { MessageSquarePlus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { submitFeedback } from "../api-client";
import { buildFeedbackContext } from "../feedback-context";
import { isFeedbackFormValid } from "../feedback-form-validation";
import { useAppFlowStore } from "../app-flow-store";
import { parseQuestionsSearch } from "../revision-flow";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Textarea } from "./ui/textarea";
import { cn } from "./ui/utils";

const FEEDBACK_TYPES: FeedbackType[] = [
  "bug",
  "improvement",
  "grading_experience",
  "other",
];

const emptyForm = {
  type: "" as FeedbackType | "",
  message: "",
  allowContact: false,
};

/**
 * Opens the product-feedback form. It sits in the page chrome, never floating:
 * a floating button covered part of whatever page was under it.
 */
export function GlobalFeedbackButton({
  className,
  labelClassName,
}: {
  className?: string;
  labelClassName?: string;
}) {
  const { t, i18n } = useTranslation("common");
  const { pathname, search } = useLocation();
  const gradingResult = useAppFlowStore((s) => s.gradingResult);
  const selectedQuestionId = useAppFlowStore((s) => s.selectedQuestion?.id ?? null);
  const fullTestSessionId = useAppFlowStore((s) => s.fullTestSessionId);
  const task1QuestionId = useAppFlowStore((s) => s.task1Question?.id ?? null);
  const task2QuestionId = useAppFlowStore((s) => s.task2Question?.id ?? null);
  const reactId = useId();
  const typeFieldId = `${reactId}-type`;
  const messageFieldId = `${reactId}-message`;
  const contactFieldId = `${reactId}-contact`;

  const [open, setOpen] = useState(false);
  const [type, setType] = useState<FeedbackType | "">(emptyForm.type);
  const [message, setMessage] = useState(emptyForm.message);
  const [allowContact, setAllowContact] = useState(emptyForm.allowContact);

  const formValid = isFeedbackFormValid({ type, message });

  const mutation = useMutation({
    mutationFn: submitFeedback,
    onSuccess: () => {
      setOpen(false);
      setType(emptyForm.type);
      setMessage(emptyForm.message);
      setAllowContact(emptyForm.allowContact);
      toast.success(t("feedback.success"));
    },
    onError: () => {
      toast.error(t("feedback.error"));
    },
  });

  function handleOpenChange(next: boolean) {
    // Keep the form open while a submission is in flight so users cannot
    // dismiss via Escape/outside-click and lose the pending UX state.
    if (mutation.isPending && !next) return;
    setOpen(next);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!formValid || !type || mutation.isPending) return;
    const parsedTab = parseQuestionsSearch(search as Record<string, unknown>).tab;
    const questionsTab =
      parsedTab === "custom" || parsedTab === "full-test" ? parsedTab : undefined;

    mutation.mutate({
      type,
      message,
      allowContact,
      context: buildFeedbackContext({
        pathname,
        questionsTab,
        locale: i18n.language,
        appVersion: __APP_VERSION__,
        hasGradingResult: Boolean(gradingResult),
        gradingSubmissionId: gradingResult?.submissionId ?? null,
        selectedQuestionId: gradingResult ? selectedQuestionId : null,
        fullTestSessionId,
        task1QuestionId,
        task2QuestionId,
      }),
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={cn("text-muted-foreground", className)}
          aria-label={t("feedback.openAria")}
        >
          <MessageSquarePlus aria-hidden="true" />
          <span className={labelClassName}>{t("feedback.openLabel")}</span>
        </Button>
      </DialogTrigger>
      <DialogContent
        className="sm:max-w-md"
        onEscapeKeyDown={(event) => {
          if (mutation.isPending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (mutation.isPending) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (mutation.isPending) event.preventDefault();
        }}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("feedback.title")}</DialogTitle>
            <DialogDescription>{t("feedback.description")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor={typeFieldId}>{t("feedback.typeLabel")}</Label>
            <Select
              value={type || undefined}
              onValueChange={(value) => setType(value as FeedbackType)}
              disabled={mutation.isPending}
            >
              <SelectTrigger id={typeFieldId} className="w-full">
                <SelectValue placeholder={t("feedback.typePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {FEEDBACK_TYPES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`feedback.types.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor={messageFieldId}>{t("feedback.messageLabel")}</Label>
            <Textarea
              id={messageFieldId}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={t("feedback.messagePlaceholder")}
              disabled={mutation.isPending}
              maxLength={1000}
              rows={5}
              className="resize-y"
            />
            <p className="text-xs text-muted-foreground">
              {t("feedback.messageHint", { min: 10, max: 1000 })}
            </p>
          </div>

          <div className="flex items-start gap-3">
            <Checkbox
              id={contactFieldId}
              checked={allowContact}
              onCheckedChange={(checked) => setAllowContact(checked === true)}
              disabled={mutation.isPending}
            />
            <Label htmlFor={contactFieldId} className="font-normal leading-snug">
              {t("feedback.allowContact")}
            </Label>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={mutation.isPending}
            >
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={!formValid || mutation.isPending}>
              {mutation.isPending ? t("feedback.submitting") : t("feedback.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
