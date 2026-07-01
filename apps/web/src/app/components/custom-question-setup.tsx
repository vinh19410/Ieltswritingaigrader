import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Loader2, Sparkles } from "lucide-react";
import type { EssaySubmission, EssayType } from "@writebuddy/contracts";
import { useAppFlowStore } from "../app-flow-store";
import { quotaQueryOptions } from "../server-state-query-options";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import type { WritingTaskType } from "./writing-questions";
import {
  StructuredEssayForm,
  getDefaultSections,
  type EssaySection,
} from "./essay-submission/structured-essay-form";
import { QuotaBlockedView } from "./quota-blocked-view";
import { CustomQuestionPromptImageInput } from "./custom-question-prompt-image-input";
import {
  CustomQuestionEssaySourceSelector,
  type CustomQuestionEssaySource,
} from "./custom-question-essay-source-selector";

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

function getTotalWords(sections: EssaySection[]): number {
  return sections.reduce((total, section) => total + countWords(section.content), 0);
}

function buildEssayContent(sections: EssaySection[]): string {
  const content = sections.map((section) => section.content.trim()).join("\n\n");
  return content.trim() ? content : "";
}

interface CustomQuestionSetupProps {
  onSubmit: (essay: EssaySubmission) => void;
  isGrading?: boolean;
}

export function CustomQuestionSetup({ onSubmit, isGrading = false }: CustomQuestionSetupProps) {
  const { t } = useTranslation("common");
  const [task, setTask] = useState<WritingTaskType>("task1");
  const [essayType, setEssayType] = useState<EssayType>(DEFAULT_ESSAY_TYPE.task1);
  const [prompt, setPrompt] = useState("");
  const [promptImageDataUrl, setPromptImageDataUrl] = useState<string | null>(null);
  const [sections, setSections] = useState<EssaySection[]>(getDefaultSections("task1"));
  const [essaySource, setEssaySource] = useState<CustomQuestionEssaySource>("text");
  const setSelectedQuestion = useAppFlowStore((state) => state.setSelectedQuestion);
  const setRevisionContent = useAppFlowStore((state) => state.setRevisionContent);
  const paywallDisabled = usePaywallDisabled();
  const quotaQuery = useQuery({ ...quotaQueryOptions(), enabled: !paywallDisabled, staleTime: 0 });

  const essayTypes = task === "task1" ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;
  const trimmedPrompt = prompt.trim();
  const content = buildEssayContent(sections);
  const totalWords = getTotalWords(sections);
  const canSubmit = trimmedPrompt.length >= 20 && totalWords >= 50 && essaySource === "text" && !isGrading;

  function handleTaskChange(nextTask: WritingTaskType) {
    if (isGrading) return;
    setTask(nextTask);
    setEssayType(DEFAULT_ESSAY_TYPE[nextTask]);
    setSections(getDefaultSections(nextTask));
  }

  function handleSubmit() {
    if (!canSubmit) return;

    setSelectedQuestion({
      id: "custom",
      task,
      type: essayType,
      title: "Custom question",
      prompt: trimmedPrompt,
      ...(task === "task1" && promptImageDataUrl ? { imageUrl: promptImageDataUrl } : {}),
    });
    setRevisionContent(content, sections);
    onSubmit({
      task,
      type: essayType,
      question: trimmedPrompt,
      content,
    });
  }

  if (!paywallDisabled && quotaQuery.isPending) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!paywallDisabled && quotaQuery.data?.remaining === 0) {
    return <QuotaBlockedView resetAt={quotaQuery.data.resetAt} />;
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

          <CustomQuestionEssaySourceSelector value={essaySource} onChange={setEssaySource} disabled={isGrading} />
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">{t("customQuestion.essayLabel")}</p>
            <span className="text-xs text-muted-foreground">
              {t("customQuestion.wordCount", { count: totalWords })}
            </span>
          </div>
          <StructuredEssayForm taskType={task} sections={sections} onChange={setSections} readOnly={isGrading} />
          <div className="flex justify-end">
            <Button onClick={handleSubmit} disabled={!canSubmit} className="gap-2" size="lg">
              {isGrading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {isGrading ? t("customQuestion.gradingCta") : t("customQuestion.submitCta")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
