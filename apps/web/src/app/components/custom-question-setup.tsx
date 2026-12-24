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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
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
const DEFAULT_ESSAY_TYPE: Record<WritingTaskType, EssayType> = { task1: "bar chart", task2: "opinion" };

function countWords(content: string): number {
  return content.split(/\s+/).filter((word) => word.length > 0).length;
}

function getWordCountClass(wordCount: number): string {
  if (wordCount >= 250) return "text-emerald-600";
  if (wordCount < 150) return "text-orange-600";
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
  const { t, i18n } = useTranslation("common");
  const submitHintId = useId();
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
  const canSubmit = trimmedPrompt.length >= 20
    && !isGrading
    && blockedReason === null
    && (uploadedFile !== null || totalWords >= 50);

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
      <div className="flex justify-center py-10">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (quotaResetAt !== undefined && !isGrading && !hasHadInput.current) {
    return <QuotaBlockedView resetAt={quotaResetAt} />;
  }

  return (
    <div className="space-y-6 rounded-lg border bg-card p-4 md:p-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-medium">{t("customQuestion.taskLabel")}</p>
            <div className="flex flex-wrap gap-2">
              {(["task1", "task2"] as WritingTaskType[]).map((taskOption) => (
                <button
                  key={taskOption}
                  type="button"
                  disabled={isGrading}
                  onClick={() => handleTaskChange(taskOption)}
                  className={`rounded-md border px-4 py-2 text-sm font-medium transition ${task === taskOption ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
                >
                  {taskOption === "task1" ? "Task 1" : "Task 2"}
                </button>
              ))}
              <Select
                value={essayType}
                disabled={isGrading}
                onValueChange={(value) => setEssayType(value as EssayType)}
              >
                <SelectTrigger className="min-w-40 capitalize">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {essayTypes.map((type) => (
                    <SelectItem key={type} value={type} className="capitalize">
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">{t("customQuestion.promptLabel")}</p>
            <Textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder={t("customQuestion.promptPlaceholder")}
              maxLength={2000}
              rows={6}
              readOnly={isGrading}
            />
            <p className="text-right text-xs text-muted-foreground">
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
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">{t("customQuestion.essayLabel")}</p>
          </div>
          <CustomQuestionEssayUpload value={uploadedFile} onChange={setUploadedFile} disabled={isGrading} />
          {!uploadedFile && (
            <>
              <Textarea
                value={essayText}
                onChange={(event) => setEssayText(event.target.value)}
                readOnly={isGrading}
                data-readonly={isGrading ? "true" : undefined}
                className="min-h-[300px] resize-y text-sm data-[readonly=true]:cursor-default data-[readonly=true]:bg-muted/30"
                placeholder={t("customQuestion.essayPlaceholder")}
              />
              <div className="flex flex-wrap items-center justify-end gap-3">
                <EssayLengthNotice content={content} />
                <p className={`text-xs ${getWordCountClass(totalWords)}`}>
                  {t("customQuestion.wordCount", { count: totalWords })}
                </p>
              </div>
            </>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p id={submitHintId} role="status" className="text-sm text-muted-foreground">
              {blockedReason}
            </p>
            <Button
              onClick={handleSubmit}
              disabled={!canSubmit}
              aria-describedby={blockedReason !== null ? submitHintId : undefined}
              className="gap-2"
              size="lg"
            >
              {isGrading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {isGrading ? t("customQuestion.gradingCta") : t("customQuestion.submitCta")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
