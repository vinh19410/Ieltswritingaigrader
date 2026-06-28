import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Sparkles, Loader2 } from "lucide-react";
import type { EssaySubmission as EssaySubmissionPayload, EssayType } from "@writebuddy/contracts";
import {
  type WritingQuestion,
  type WritingTaskType,
} from "./writing-questions";
import { WritingGuidePanel } from "./essay-submission/writing-guide-panel";
import { CollocationSuggestionsPanel } from "./essay-submission/collocation-suggestions-panel";
import { WritingTimer } from "./essay-submission/writing-timer";
import {
  StructuredEssayForm,
  getDefaultSections,
  type EssaySection,
} from "./essay-submission/structured-essay-form";
import { useAppFlowStore } from "../app-flow-store";
import { cn } from "./ui/utils";

interface EssaySubmissionProps {
  onSubmit: (essay: EssaySubmissionPayload) => void;
  selectedQuestion: WritingQuestion | null;
  isGrading?: boolean;
  initialSections?: EssaySection[];
  hideSubmitButton?: boolean;
  hideWritingTimer?: boolean;
  editorClassName?: string;
  onSectionsChange?: (sections: EssaySection[]) => void;
}

export function EssaySubmission({
  onSubmit,
  selectedQuestion,
  isGrading = false,
  initialSections,
  hideSubmitButton = false,
  hideWritingTimer = false,
  editorClassName,
  onSectionsChange,
}: EssaySubmissionProps) {
  const { t } = useTranslation('submission');
  const setRevisionContent = useAppFlowStore((s) => s.setRevisionContent);
  const [taskType, setTaskType] = useState<WritingTaskType>(selectedQuestion?.task ?? "task2");
  const [essayType, setEssayType] = useState<EssayType>((selectedQuestion?.type as EssayType | undefined) ?? "opinion");
  const [question, setQuestion] = useState<string>(selectedQuestion?.prompt ?? "");
  const [sections, setSections] = useState<EssaySection[]>(
    getDefaultSections(selectedQuestion?.task ?? "task2")
  );

  useEffect(() => {
    if (!selectedQuestion) return;
    setTaskType(selectedQuestion.task);
    setEssayType(selectedQuestion.type as EssayType);
    setQuestion(selectedQuestion.prompt);
    setSections(getDefaultSections(selectedQuestion.task));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedQuestion?.id]);

  useEffect(() => {
    if (initialSections && initialSections.length > 0) {
      setSections(initialSections);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasPreselectedQuestion = selectedQuestion !== null;

  const handleTaskTypeChange = (value: string) => {
    if (hasPreselectedQuestion) return;
    const nextTaskType = value as WritingTaskType;
    setTaskType(nextTaskType);
    setEssayType(nextTaskType === "task1" ? "report" : "opinion");
    setQuestion("");
    setSections(getDefaultSections(nextTaskType));
  };

  const handleSubmit = () => {
    const fullContent = sections.map((s) => s.content.trim()).join("\n\n");
    if (!fullContent.trim() || !question.trim()) return;
    setRevisionContent(fullContent, sections);
    onSubmit({ task: taskType, type: essayType, content: fullContent, question });
  };

  const handleSectionsChange = (nextSections: EssaySection[]) => {
    setSections(nextSections);
    onSectionsChange?.(nextSections);
  };

  const totalWords = sections.reduce(
    (sum, s) => sum + s.content.split(/\s+/).filter((w) => w.length > 0).length,
    0
  );

  const displayQuestion = selectedQuestion ?? (question
    ? { id: "custom", task: taskType, type: essayType, title: "Custom", prompt: question }
    : null);

  return (
    <div className={cn("relative flex h-[calc(100vh-4rem)] w-full gap-0 overflow-hidden", editorClassName)}>
      {isGrading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">{t('gradingInProgress')}</p>
          </div>
        </div>
      )}
      <aside className="hidden w-80 shrink-0 border-r bg-muted/20 lg:block">
        <div className="flex h-12 items-center border-b px-4">
          <h2 className="text-sm font-semibold">{t('guide.title')}</h2>
        </div>
        <div className="h-[calc(100%-3rem)]">
          <WritingGuidePanel question={displayQuestion as WritingQuestion | null} />
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        {initialSections && initialSections.length > 0 && (
          <div className="px-4 py-2 text-sm bg-primary/10 text-primary border-b">
            {t('revisingBanner')}
          </div>
        )}
        <div className="flex h-12 items-center justify-between border-b px-4">
          <div className="flex items-center gap-3">
            {!hasPreselectedQuestion && (
              <div className="flex items-center gap-2">
                <Select value={taskType} onValueChange={handleTaskTypeChange}>
                  <SelectTrigger className="h-8 w-[140px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="task1">Task 1</SelectItem>
                    <SelectItem value="task2">Task 2</SelectItem>
                  </SelectContent>
                </Select>

                {taskType === "task2" && (
                  <Select value={essayType} onValueChange={(value) => setEssayType(value as EssayType)}>
                    <SelectTrigger className="h-8 w-[160px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="opinion">Opinion</SelectItem>
                      <SelectItem value="discussion">Discussion</SelectItem>
                      <SelectItem value="advantages">Advantages/Disadvantages</SelectItem>
                      <SelectItem value="problem-solution">Problem-Solution</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            {!hideWritingTimer && <WritingTimer />}
            <span className="text-xs text-muted-foreground">
              {t('wordCountShort', { count: totalWords })}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          <StructuredEssayForm
            taskType={taskType}
            sections={sections}
            onChange={handleSectionsChange}
          />
        </div>

        {!hideSubmitButton && (
          <div className="flex items-center justify-between border-t px-4 py-3">
            <Button
              onClick={handleSubmit}
              disabled={isGrading || totalWords < 50 || !question.trim()}
              className="gap-2"
              size="lg"
            >
              {isGrading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {isGrading ? t('gradingInProgress') : t('grade')}
            </Button>
          </div>
        )}
      </main>

      <aside className="hidden w-72 shrink-0 border-l bg-muted/20 xl:block">
        <div className="flex h-12 items-center border-b px-4">
          <h2 className="text-sm font-semibold">Collocations</h2>
        </div>
        <div className="h-[calc(100%-3rem)]">
          <CollocationSuggestionsPanel question={displayQuestion as WritingQuestion | null} />
        </div>
      </aside>
    </div>
  );
}
