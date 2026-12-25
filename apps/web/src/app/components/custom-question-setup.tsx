import { useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Loader2, Sparkles } from "lucide-react";
import type { EssaySubmission, EssayType } from "@writebuddy/contracts";
import { useAppFlowStore } from "../app-flow-store";
import { isEssayTooLong } from "../essay-length";
import { useOpenEditor } from "../open-draft";
import { quotaQueryOptions } from "../server-state-query-options";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { getSubmitBlockedReason } from "../submit-blocked-reason";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Skeleton } from "./ui/skeleton";
import { Textarea } from "./ui/textarea";
import type { WritingTaskType } from "./writing-questions";
import { EssayLengthNotice } from "./essay-length-notice";
import { QuotaBlockedView } from "./quota-blocked-view";
import { CustomQuestionPromptImageInput } from "./custom-question-prompt-image-input";
import { CustomQuestionEssayUpload } from "./custom-question-essay-upload";
import type { CustomQuestionFormState } from "../revision-flow";

const TASK1_ESSAY_TYPES: EssayType[] = ["bar chart", "line graph", "pie chart", "table", "map", "process", "mixed"];
const TASK2_ESSAY_TYPES: EssayType[] = [
  "opinion",
  "discussion",
  "agree or disagree",
  "advantages and disadvantages",
  "causes, problems and solutions",
  "two-part question",
  "positive or negative development",
];
const MIN_PROMPT_LENGTH = 20;
const MIN_ESSAY_WORDS = 50;
const DEFAULT_ESSAY_TYPE: Record<WritingTaskType, EssayType> = { task1: "bar chart", task2: "opinion" };

function countWords(content: string): number {
  return content.split(/\s+/).filter((word) => word.length > 0).length;
}

function getWordCountClass(wordCount: number): string {
  if (wordCount >= 250) return "text-success-soft-foreground";
  if (wordCount < 150) return "text-warning-soft-foreground";
  return "text-muted-foreground";
}

type CustomQuestionSetupProps = {
  onSubmit: (essay: EssaySubmission) => void;
  onSubmitWithFile: (essay: Omit<EssaySubmission, "content">, file: File) => void;
  isGrading?: boolean;
  initialState: CustomQuestionFormState;
  isRevision: boolean;
};

export function CustomQuestionSetup({
  onSubmit,
  onSubmitWithFile,
  isGrading = false,
  initialState,
  isRevision,
}: CustomQuestionSetupProps) {
  const { t, i18n } = useTranslation(["common", "questions"]);
  const fieldId = useId();
  const submitHintId = `${fieldId}-submit-hint`;
  const [task, setTask] = useState<WritingTaskType>(initialState.task);
  const [essayType, setEssayType] = useState<EssayType>(initialState.essayType);
  const [prompt, setPrompt] = useState(initialState.prompt);
  const [promptImageDataUrl, setPromptImageDataUrl] = useState<string | null>(initialState.promptImageDataUrl);
  const [essayText, setEssayText] = useState(initialState.essayText);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const updateSelectedQuestion = useAppFlowStore((state) => (
    isRevision ? state.setSelectedQuestionForRevision : state.setSelectedQuestion
  ));
  const setRevisionContent = useAppFlowStore((state) => state.setRevisionContent);
  const paywallDisabled = usePaywallDisabled();
  const quotaQuery = useQuery({ ...quotaQueryOptions(), enabled: !paywallDisabled, staleTime: 0 });

  const essayTypes = task === "task1" ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;
  const trimmedPrompt = prompt.trim();
  const content = essayText.trim();
  const totalWords = countWords(essayText);
  const hasQuestionOrFile = Boolean(trimmedPrompt || promptImageDataUrl || uploadedFile);
  useOpenEditor(uploadedFile ? [] : [content], hasQuestionOrFile);

  const quotaResetAt = !paywallDisabled && quotaQuery.data?.remaining === 0 ? quotaQuery.data.resetAt : undefined;
  const blockedReason = isGrading
    ? null
    : getSubmitBlockedReason(t, i18n.language, {
        isTooLong: uploadedFile === null && isEssayTooLong(content),
        quotaResetAt,
      });
  const isPromptTooShort = trimmedPrompt.length < MIN_PROMPT_LENGTH;
  const isEssayTooShort = uploadedFile === null && totalWords < MIN_ESSAY_WORDS;
  const canSubmit = !isGrading && blockedReason === null && !isPromptTooShort && !isEssayTooShort;
  const submitHint = blockedReason ?? getMissingInputHint();

  function getMissingInputHint(): string | null {
    if (isGrading) return null;
    if (isPromptTooShort) return t("questions:custom.promptTooShort", { min: MIN_PROMPT_LENGTH });
    if (isEssayTooShort) return t("questions:custom.essayTooShort", { min: MIN_ESSAY_WORDS });
    return null;
  }

  // Sticky: clearing the form to start over must not swap it for the quota screen.
  const hasHadInput = useRef(false);
  if (content || hasQuestionOrFile) hasHadInput.current = true;

  function handleTaskChange(nextTask: WritingTaskType) {
    if (isGrading) return;
    setTask(nextTask);
    setEssayType(DEFAULT_ESSAY_TYPE[nextTask]);
    setEssayText("");
    setUploadedFile(null);
  }

  function handleSubmit() {
    if (!canSubmit) return;

    const submission: Omit<EssaySubmission, "content"> = {
      task,
      type: essayType,
      question: trimmedPrompt,
    };

    const nextQuestion = {
      id: "custom",
      task: submission.task,
      type: submission.type,
      title: "Custom question",
      prompt: submission.question,
      ...(task === "task1" && promptImageDataUrl ? { imageUrl: promptImageDataUrl } : {}),
    };

    updateSelectedQuestion(nextQuestion);

    if (uploadedFile) {
      onSubmitWithFile(submission, uploadedFile);
      return;
    }

    setRevisionContent(content);
    onSubmit({ ...submission, content });
  }

  // First load only: a refetch after an error is pending again and must not hide the form.
  if (!paywallDisabled && !quotaQuery.isFetched) {
    return (
      <div role="status" aria-busy="true" className="mx-auto w-full max-w-[780px]">
        <span className="sr-only">{t("questions:custom.loading")}</span>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (quotaResetAt !== undefined && !isGrading && !hasHadInput.current) {
    return <QuotaBlockedView resetAt={quotaResetAt} />;
  }

  return (
    <section className="mx-auto w-full max-w-[780px] space-y-6 rounded-xl border bg-card p-4 shadow-xs md:p-6">
      <div className="space-y-1.5">
        <h2 className="text-lg leading-7 font-bold">{t("questions:custom.title")}</h2>
        <p className="text-sm leading-5.5 text-muted-foreground">{t("questions:custom.description")}</p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <p id={`${fieldId}-task`} className="text-sm leading-none font-medium">{t("customQuestion.taskLabel")}</p>
          <div role="group" aria-labelledby={`${fieldId}-task`} className="flex gap-2">
            {(["task1", "task2"] as const).map((taskOption) => (
              <Button
                key={taskOption}
                type="button"
                variant={task === taskOption ? "soft" : "outline"}
                aria-pressed={task === taskOption}
                disabled={isGrading}
                onClick={() => handleTaskChange(taskOption)}
                className="flex-1"
              >
                {t(`questions:custom.task.${taskOption}`)}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${fieldId}-type`}>{t("questions:custom.essayTypeLabel")}</Label>
          <Select
            value={essayType}
            disabled={isGrading}
            onValueChange={(value) => setEssayType(value as EssayType)}
          >
            <SelectTrigger id={`${fieldId}-type`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {essayTypes.map((type) => (
                <SelectItem key={type} value={type}>
                  {t(`questions:custom.essayTypes.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-prompt`}>{t("customQuestion.promptLabel")}</Label>
        <Textarea
          id={`${fieldId}-prompt`}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={t("customQuestion.promptPlaceholder")}
          maxLength={2000}
          rows={4}
          className="min-h-28"
          readOnly={isGrading}
        />
        <p className="text-right text-xs tabular-nums text-muted-foreground">
          {t("customQuestion.promptCharCount", { count: prompt.length })}
        </p>
      </div>

      {task === "task1" && (
        <CustomQuestionPromptImageInput
          value={promptImageDataUrl}
          onChange={setPromptImageDataUrl}
          disabled={isGrading}
        />
      )}

      {!uploadedFile && (
        <div className="space-y-2">
          <Label htmlFor={`${fieldId}-essay`}>{t("customQuestion.essayLabel")}</Label>
          <Textarea
            id={`${fieldId}-essay`}
            value={essayText}
            onChange={(event) => setEssayText(event.target.value)}
            readOnly={isGrading}
            data-readonly={isGrading ? "true" : undefined}
            className="min-h-75 resize-y font-serif text-base leading-[1.85] data-[readonly=true]:cursor-default data-[readonly=true]:bg-muted md:text-base"
            placeholder={t("customQuestion.essayPlaceholder")}
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <EssayLengthNotice content={content} />
            <p className={`text-xs tabular-nums ${getWordCountClass(totalWords)}`}>
              {t("customQuestion.wordCount", { count: totalWords })}
            </p>
          </div>
        </div>
      )}

      <CustomQuestionEssayUpload value={uploadedFile} onChange={setUploadedFile} disabled={isGrading} />

      <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-5">
        <p id={submitHintId} role="status" className="text-sm text-muted-foreground">
          {submitHint}
        </p>
        <Button
          onClick={handleSubmit}
          disabled={!canSubmit}
          aria-describedby={submitHint !== null ? submitHintId : undefined}
          size="lg"
        >
          {isGrading
            ? <Loader2 className="animate-spin" aria-hidden="true" />
            : <Sparkles aria-hidden="true" />}
          {isGrading ? t("customQuestion.gradingCta") : t("customQuestion.submitCta")}
        </Button>
      </div>
    </section>
  );
}
