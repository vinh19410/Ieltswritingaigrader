import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  getTaskLabel,
  getTypeLabel,
  type EssaySubmission as EssaySubmissionPayload,
  type EssayType,
} from "@writebuddy/contracts";
import {
  type WritingQuestion,
  type WritingTaskType,
} from "./writing-questions";
import { Badge } from "./ui/badge";
import { WritingGuidePanel } from "./essay-submission/writing-guide-panel";
import { CollocationSuggestionsPanel } from "./essay-submission/collocation-suggestions-panel";
import { getEssaySubmissionLayout } from "./essay-submission/essay-submission-layout";
import { WritingTimer } from "./essay-submission/writing-timer";
import {
  StructuredEssayForm,
  getDefaultSections,
  type EssaySection,
} from "./essay-submission/structured-essay-form";
import { useAppFlowStore } from "../app-flow-store";
import {
  collocationSuggestionsQueryOptions,
  isSampleEssayCacheFresh,
  sampleEssayQueryOptions,
} from "../server-state-query-options";
import { Switch } from "./ui/switch";
import { cn } from "./ui/utils";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "./ui/resizable";
import { useMediaQuery } from "../hooks/use-media-query";
import { GradingInProgressOverlay } from "./grading-in-progress-overlay";
import { GradingResultsSkeleton } from "./grading-results-skeleton";
import { useWaitTelemetry } from "../hooks/use-wait-telemetry";

interface EssaySubmissionProps {
  onSubmit: (essay: EssaySubmissionPayload) => void;
  selectedQuestion: WritingQuestion | null;
  isGrading?: boolean;
  initialSections?: EssaySection[];
  hideSubmitButton?: boolean;
  hideWritingTimer?: boolean;
  editorClassName?: string;
  onSectionsChange?: (sections: EssaySection[]) => void;
  isRevision?: boolean;
  enableSampleMode?: boolean;
}

type BuildEssayPayloadOptions = {
  allowIncomplete: boolean;
};

/** Minimum words before the grade button enables. Mirrored in `data-min-words` for agents. */
const MIN_SUBMIT_WORDS = 50;

type SubmitDisabledReason = "grading" | "sample-mode" | "missing-question" | "below-min-words";

function cloneSections(sections: EssaySection[]): EssaySection[] {
  return sections.map((section) => ({ ...section }));
}

function fillSampleSections(
  taskType: WritingTaskType,
  sampleSections: Array<{ id: string; content: string }>,
): EssaySection[] {
  const samplesById = new Map(sampleSections.map((section) => [section.id, section.content]));
  return getDefaultSections(taskType).map((section) => ({
    ...section,
    content: samplesById.get(section.id) ?? "",
  }));
}

function canFetchSampleEssay(selectedQuestion: WritingQuestion | null): selectedQuestion is WritingQuestion {
  return Boolean(selectedQuestion && selectedQuestion.id !== "custom" && !selectedQuestion.id.startsWith("fallback-"));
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
  isRevision = false,
  enableSampleMode = true,
}: EssaySubmissionProps) {
  useWaitTelemetry("grading", isGrading);
  const { t } = useTranslation('submission');
  const queryClient = useQueryClient();
  const setRevisionContent = useAppFlowStore((s) => s.setRevisionContent);
  const isLg = useMediaQuery("(min-width: 1024px)");
  const [taskType, setTaskType] = useState<WritingTaskType>(selectedQuestion?.task ?? "task2");
  const [essayType, setEssayType] = useState<EssayType>((selectedQuestion?.type as EssayType | undefined) ?? "opinion");
  const [question, setQuestion] = useState<string>(selectedQuestion?.prompt ?? "");
  const [sections, setSections] = useState<EssaySection[]>(
    getDefaultSections(selectedQuestion?.task ?? "task2")
  );
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [isFetchingSample, setIsFetchingSample] = useState(false);
  const [timeUpDialogOpen, setTimeUpDialogOpen] = useState(false);
  const [timeUpAcknowledged, setTimeUpAcknowledged] = useState(false);
  const userSectionsSnapshot = useRef<EssaySection[] | null>(null);
  const sampleRequestId = useRef(0);

  useEffect(() => {
    if (!selectedQuestion) return;
    setTaskType(selectedQuestion.task);
    setEssayType(selectedQuestion.type as EssayType);
    setQuestion(selectedQuestion.prompt);
    setSections(getDefaultSections(selectedQuestion.task));
    setIsSampleMode(false);
    setIsFetchingSample(false);
    setTimeUpDialogOpen(false);
    setTimeUpAcknowledged(false);
    userSectionsSnapshot.current = null;
    sampleRequestId.current += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedQuestion?.id]);

  useEffect(() => {
    setTimeUpDialogOpen(false);
    setTimeUpAcknowledged(false);
  }, [taskType]);

  useEffect(() => {
    if (initialSections && initialSections.length > 0) {
      setSections(initialSections);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasPreselectedQuestion = selectedQuestion !== null;
  // Custom mode keeps the configured prompt immutable once the user reaches submit.
  const isCustomQuestion = !selectedQuestion || selectedQuestion.id === 'custom';
  const showSampleSwitch = enableSampleMode && !isRevision && canFetchSampleEssay(selectedQuestion);

  useEffect(() => {
    if (!showSampleSwitch || !selectedQuestion) return;
    void queryClient.prefetchQuery(sampleEssayQueryOptions(selectedQuestion.id));
  }, [queryClient, selectedQuestion?.id, showSampleSwitch]);

  const handleTaskTypeChange = (value: string) => {
    if (hasPreselectedQuestion) return;
    const nextTaskType = value as WritingTaskType;
    setTaskType(nextTaskType);
    setEssayType(nextTaskType === "task1" ? "report" : "opinion");
    setQuestion("");
    setSections(getDefaultSections(nextTaskType));
  };

  const buildEssayPayload = ({ allowIncomplete }: BuildEssayPayloadOptions): EssaySubmissionPayload | null => {
    const fullContent = sections.map((s) => s.content.trim()).join("\n\n");
    if (!question.trim()) return null;
    if (!allowIncomplete && !fullContent.trim()) return null;

    const content = fullContent.trim() ? fullContent : "";
    setRevisionContent(content, sections);

    return {
      task: taskType,
      type: essayType,
      content,
      question,
      ...(selectedQuestion && selectedQuestion.id !== "custom" && { questionId: selectedQuestion.id }),
    };
  };

  const handleSubmit = () => {
    const payload = buildEssayPayload({ allowIncomplete: false });
    if (!payload) return;

    onSubmit(payload);
  };

  const handleTimeUp = useCallback(() => {
    if (hideWritingTimer || timeUpAcknowledged || isGrading) return;
    setTimeUpDialogOpen(true);
  }, [hideWritingTimer, isGrading, timeUpAcknowledged]);

  const handleTimeUpDialogOpenChange = (open: boolean) => {
    setTimeUpDialogOpen(open);
    if (!open) {
      setTimeUpAcknowledged(true);
    }
  };

  const handleContinueWriting = () => {
    setTimeUpAcknowledged(true);
    setTimeUpDialogOpen(false);
  };

  const handleSubmitExpiredDraft = () => {
    if (isSampleMode) return;

    setTimeUpAcknowledged(true);
    setTimeUpDialogOpen(false);

    const payload = buildEssayPayload({ allowIncomplete: true });
    if (!payload) return;

    onSubmit(payload);
  };

  const handleSectionsChange = (nextSections: EssaySection[]) => {
    setSections(nextSections);
    onSectionsChange?.(nextSections);
  };

  const handleSampleToggle = async (on: boolean) => {
    if (!canFetchSampleEssay(selectedQuestion) || isFetchingSample) return;

    if (!on) {
      if (userSectionsSnapshot.current) {
        handleSectionsChange(cloneSections(userSectionsSnapshot.current));
      }
      userSectionsSnapshot.current = null;
      setIsSampleMode(false);
      return;
    }

    userSectionsSnapshot.current = cloneSections(sections);
    const requestId = sampleRequestId.current + 1;
    sampleRequestId.current = requestId;
    setIsSampleMode(true);

    const sampleEssayOptions = sampleEssayQueryOptions(selectedQuestion.id);
    const cached = queryClient.getQueryData<{
      sections: Array<{ id: string; content: string }>;
    }>(sampleEssayOptions.queryKey);
    const cachedAt = queryClient.getQueryState(sampleEssayOptions.queryKey)?.dataUpdatedAt ?? 0;
    if (cached && isSampleEssayCacheFresh(cachedAt)) {
      handleSectionsChange(fillSampleSections(taskType, cached.sections));
      return;
    }
    setIsFetchingSample(true);

    try {
      const data = await queryClient.fetchQuery(sampleEssayOptions);
      if (sampleRequestId.current !== requestId) return;
      // The freshly generated essay anchors to the CURRENT guide + collocation
      // caches; those queries carry a 30min staleTime, so invalidate them here
      // to avoid highlighting stale collocations over the new essay.
      void queryClient.invalidateQueries({ queryKey: ["collocations", selectedQuestion.id] });
      void queryClient.invalidateQueries({ queryKey: ["writing-guide", selectedQuestion.id] });
      handleSectionsChange(fillSampleSections(taskType, data.sections));
    } catch {
      if (sampleRequestId.current !== requestId) return;
      if (userSectionsSnapshot.current) {
        handleSectionsChange(cloneSections(userSectionsSnapshot.current));
      }
      userSectionsSnapshot.current = null;
      setIsSampleMode(false);
      toast.error(t('sampleFetchError'));
    } finally {
      if (sampleRequestId.current === requestId) {
        setIsFetchingSample(false);
      }
    }
  };

  const collocationsQuery = useQuery({
    ...collocationSuggestionsQueryOptions(selectedQuestion?.id),
    enabled: isSampleMode && canFetchSampleEssay(selectedQuestion),
  });
  // Single-word phrases are filtered before matching: the highlight matcher
  // is substring-based (no word boundaries), so "peak" would also light up
  // inside "speak".
  const highlightItems = isSampleMode
    ? (collocationsQuery.data?.groups.flatMap((group) => group.items) ?? []).filter(
        (item) => item.phrase.trim().split(/\s+/).length >= 2,
      )
    : undefined;

  const totalWords = sections.reduce(
    (sum, s) => sum + s.content.split(/\s+/).filter((w) => w.length > 0).length,
    0
  );

  // A single, ordered reason makes the disabled state explainable to agents (and tests)
  // instead of forcing them to infer it from a greyed-out button.
  const submitDisabledReason: SubmitDisabledReason | null = isGrading
    ? "grading"
    : isSampleMode
      ? "sample-mode"
      : !question.trim()
        ? "missing-question"
        : totalWords < MIN_SUBMIT_WORDS
          ? "below-min-words"
          : null;
  const editorState = isGrading
    ? "grading"
    : isFetchingSample
      ? "loading-sample"
      : isSampleMode
        ? "sample"
        : "editing";

  const displayQuestion = selectedQuestion ?? (question
    ? { id: "custom", task: taskType, type: essayType, title: "Custom", prompt: question }
    : null);

  // Viewport ≥1024 shares one layout; concrete Mini/Air/Pro widths live in helper tests.
  const layout = getEssaySubmissionLayout({
    width: isLg ? 1024 : 1023,
    isCustomQuestion,
  });
  const timerResetKey = `${selectedQuestion?.id ?? "manual"}:${isRevision ? "revision" : "draft"}`;

  return (
    <ResizablePanelGroup
      direction="horizontal"
      className={cn("relative h-full w-full overflow-hidden", editorClassName)}
    >
      {!hideWritingTimer && (
        <AlertDialog open={timeUpDialogOpen} onOpenChange={handleTimeUpDialogOpenChange}>
          <AlertDialogContent data-testid="time-up-dialog">
            <AlertDialogHeader>
              <AlertDialogTitle>{t('timeUpDialog.title')}</AlertDialogTitle>
              <AlertDialogDescription>{t('timeUpDialog.description')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={handleContinueWriting} data-testid="time-up-continue">
                {t('timeUpDialog.continueWriting')}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleSubmitExpiredDraft}
                disabled={isGrading || isSampleMode}
                data-testid="time-up-submit"
              >
                {t('timeUpDialog.submitNow')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {isGrading && <GradingInProgressOverlay />}

      {layout.showGuide && (
        <>
          <ResizablePanel id="guide" defaultSize={layout.guideDefaultSize} minSize={15}>
            <aside
              className="flex h-full w-full flex-col border-r bg-muted/20"
              aria-labelledby="essay-guide-title"
              data-testid="writing-guide-panel"
            >
              <div className="flex h-12 items-center border-b px-4">
                <h2 id="essay-guide-title" className="text-sm font-semibold">{t('guide.title')}</h2>
              </div>
              <div className="h-[calc(100%-3rem)]">
                <WritingGuidePanel question={displayQuestion as WritingQuestion | null} />
              </div>
            </aside>
          </ResizablePanel>
          <ResizableHandle withHandle />
        </>
      )}

      <ResizablePanel id="editor" defaultSize={layout.editorDefaultSize} minSize={40}>
        <main
          className="flex h-full min-w-0 flex-col"
          data-testid="essay-editor"
          data-agent-state={editorState}
          data-question-id={selectedQuestion?.id ?? "manual"}
          data-task={taskType}
          data-essay-type={essayType}
          aria-busy={isGrading}
        >
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b px-4 py-2" data-testid="essay-toolbar">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              {!hasPreselectedQuestion && (
                <div className="flex items-center gap-2">
                  <Select value={taskType} onValueChange={handleTaskTypeChange} disabled={isGrading}>
                    <SelectTrigger className="h-8 w-[140px] text-xs" aria-label="Task" data-testid="essay-task-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="task1">Task 1</SelectItem>
                      <SelectItem value="task2">Task 2</SelectItem>
                    </SelectContent>
                  </Select>

                  {taskType === "task2" && (
                    <Select value={essayType} onValueChange={(value) => setEssayType(value as EssayType)} disabled={isGrading}>
                      <SelectTrigger className="h-8 w-[160px] text-xs" aria-label="Essay type" data-testid="essay-type-select">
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
              {isCustomQuestion && hasPreselectedQuestion && (
                <div className="flex h-8 items-center gap-2">
                  <Badge variant="secondary" className="h-7 px-3">
                    {getTaskLabel(taskType)}
                  </Badge>
                  <Badge variant="outline" className="h-7 px-3">
                    {getTypeLabel(essayType)}
                  </Badge>
                </div>
              )}
              {showSampleSwitch && (
                <div className={cn("flex h-8 min-w-0 items-center gap-2", !hasPreselectedQuestion && "border-l pl-3")}>
                  <Switch
                    id="sample-mode"
                    checked={isSampleMode}
                    disabled={isFetchingSample || isGrading}
                    onCheckedChange={handleSampleToggle}
                    aria-busy={isFetchingSample}
                    data-testid="sample-mode-switch"
                  />
                  <label
                    htmlFor="sample-mode"
                    className="flex cursor-pointer select-none items-center gap-1.5 text-xs text-muted-foreground"
                  >
                    {isFetchingSample && <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />}
                    <span className="truncate">{isFetchingSample ? t('sampleLoading') : t('sampleMode')}</span>
                  </label>
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
              {!hideWritingTimer && (
                <WritingTimer
                  taskType={taskType}
                  resetKey={timerResetKey}
                  onTimeUp={handleTimeUp}
                />
              )}
              <span
                id="essay-word-count"
                className="text-xs text-muted-foreground"
                data-testid="essay-word-count"
                data-word-count={totalWords}
                data-min-words={MIN_SUBMIT_WORDS}
              >
                {t('wordCountShort', { count: totalWords })}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4">
            <StructuredEssayForm
              taskType={taskType}
              sections={sections}
              onChange={handleSectionsChange}
              readOnly={isGrading || isSampleMode}
              highlightCollocations={isSampleMode ? highlightItems : undefined}
            />
            {isGrading && <GradingResultsSkeleton />}
            {!hideSubmitButton && (
              <div className="flex items-center justify-between pt-4 pb-2">
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitDisabledReason !== null}
                  aria-describedby="essay-word-count"
                  data-testid="essay-submit-button"
                  data-disabled-reason={submitDisabledReason ?? undefined}
                  className="gap-2"
                  size="lg"
                >
                  {isGrading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
                  {isGrading ? t('gradingInProgress') : t('grade')}
                </Button>
              </div>
            )}
          </div>
        </main>
      </ResizablePanel>

      {layout.showCollocations && (
        <>
          <ResizableHandle withHandle />
          <ResizablePanel id="collocations" defaultSize={layout.collocationDefaultSize} minSize={15}>
            <aside
              className="flex h-full w-full flex-col border-l bg-muted/20"
              aria-labelledby="essay-collocations-title"
              data-testid="collocations-panel"
            >
              <div className="flex h-12 items-center border-b px-4">
                <h2 id="essay-collocations-title" className="text-sm font-semibold">Collocations</h2>
              </div>
              <div className="h-[calc(100%-3rem)]">
                <CollocationSuggestionsPanel question={displayQuestion as WritingQuestion | null} />
              </div>
            </aside>
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  );
}
