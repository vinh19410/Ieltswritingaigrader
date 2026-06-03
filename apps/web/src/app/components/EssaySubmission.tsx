import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { ArrowLeft, Sparkles, Loader2 } from "lucide-react";
import type { EssaySubmission as EssaySubmissionPayload, EssayType } from "@writebuddy/contracts";
import {
  type WritingQuestion,
  type WritingTaskType,
} from "./writing-questions";
import { WritingGuidePanel } from "./essay-submission/writing-guide-panel";
import { VocabularyPanel } from "./essay-submission/vocabulary-panel";
import { WritingTimer } from "./essay-submission/writing-timer";
import {
  StructuredEssayForm,
  getDefaultSections,
  type EssaySection,
} from "./essay-submission/structured-essay-form";

interface EssaySubmissionProps {
  onSubmit: (essay: EssaySubmissionPayload) => void;
  selectedQuestion: WritingQuestion | null;
  isGrading?: boolean;
  onChooseDifferentQuestion: () => void;
}

export function EssaySubmission({
  onSubmit,
  selectedQuestion,
  isGrading = false,
  onChooseDifferentQuestion,
}: EssaySubmissionProps) {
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
    onSubmit({ task: taskType, type: essayType, content: fullContent, question });
  };

  const totalWords = sections.reduce(
    (sum, s) => sum + s.content.split(/\s+/).filter((w) => w.length > 0).length,
    0
  );

  const displayQuestion = selectedQuestion ?? (question
    ? { id: "custom", task: taskType, type: essayType, title: "Custom", prompt: question }
    : null);

  return (
    <div className="relative flex h-[calc(100vh-4rem)] w-full gap-0 overflow-hidden">
      {isGrading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">Đang chấm điểm...</p>
          </div>
        </div>
      )}
      {/* Left Panel — Writing Guide */}
      <aside className="hidden w-80 shrink-0 border-r bg-muted/20 lg:block">
        <div className="flex h-12 items-center border-b px-4">
          <h2 className="text-sm font-semibold">Hướng dẫn viết bài</h2>
        </div>
        <div className="h-[calc(100%-3rem)]">
          <WritingGuidePanel question={displayQuestion as WritingQuestion | null} />
        </div>
      </aside>

      {/* Center Panel — Essay Form */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <div className="flex h-12 items-center justify-between border-b px-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={onChooseDifferentQuestion}
              className="gap-1.5"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">Chọn đề khác</span>
            </Button>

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
            <WritingTimer />
            <span className="text-xs text-muted-foreground">
              <span className="font-medium tabular-nums">{totalWords}</span> từ
            </span>
          </div>
        </div>

        {/* Essay sections */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <StructuredEssayForm
            taskType={taskType}
            sections={sections}
            onChange={setSections}
          />
        </div>

        {/* Bottom action bar */}
        <div className="flex items-center justify-between border-t px-4 py-3">
          <Button
            onClick={handleSubmit}
            disabled={isGrading || totalWords < 50 || !question.trim()}
            className="gap-2"
            size="lg"
          >
            {isGrading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {isGrading ? "Đang chấm điểm..." : "Chấm điểm"}
          </Button>
        </div>
      </main>

      {/* Right Panel — Vocabulary */}
      <aside className="hidden w-72 shrink-0 border-l bg-muted/20 xl:block">
        <div className="flex h-12 items-center border-b px-4">
          <h2 className="text-sm font-semibold">Tra từ vựng</h2>
        </div>
        <div className="p-4">
          <VocabularyPanel />
        </div>
      </aside>
    </div>
  );
}
