import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ImperativePanelHandle } from "react-resizable-panels";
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
import { ListTree, Loader2, Quote } from "lucide-react";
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
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import { WritingGuidePanel } from "./essay-submission/writing-guide-panel";
import { CollocationSuggestionsPanel } from "./essay-submission/collocation-suggestions-panel";
import { getEssaySubmissionLayout } from "./essay-submission/essay-submission-layout";
import { EssaySubmitAction } from "./essay-submission/essay-submit-action";
import { WritingTimer } from "./essay-submission/writing-timer";
import { StudioSideColumn } from "./essay-submission/studio-side-column";
import { useReturnFocus } from "./essay-submission/use-return-focus";
import {
  StructuredEssayForm,
  countEssayWords,
  getDefaultSections,
  type EssaySection,
} from "./essay-submission/structured-essay-form";
import { EssayViewModeToggle } from "./essay-submission/essay-view-mode-toggle";
import { useAppFlowStore } from "../app-flow-store";
import {
  convertSections,
  haveSameContents,
  readEssayViewMode,
  saveEssayViewMode,
  type EssayViewMode,
} from "../essay-view-mode";
import { isEssayTooLong, joinEssaySections } from "../essay-length";
import { useOpenEditor } from "../open-draft";
import { getSubmitBlockedReason } from "../submit-blocked-reason";
import {
  collocationSuggestionsQueryOptions,
  isSampleEssayCacheFresh,
  sampleEssayQueryOptions,
} from "../server-state-query-options";
import { EssayLengthNotice } from "./essay-length-notice";
import { QuotaBlockedView } from "./quota-blocked-view";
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
  /** Set only when today's gradings are used up. Blocks submitting but never hides a draft. */
  quotaResetAt?: string;
}

/** Below this the grader has too little to work with. */
const MINIMUM_WORDS_TO_SUBMIT = 50;

type SideColumn = "guide" | "collocations";

type BuildEssayPayloadOptions = {
  allowIncomplete: boolean;
};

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
  quotaResetAt,
}: EssaySubmissionProps) {
  useWaitTelemetry("grading", isGrading);
  const { t, i18n } = useTranslation(['submission', 'studio']);
  const queryClient = useQueryClient();
  const setRevisionContent = useAppFlowStore((s) => s.setRevisionContent);
  const isLg = useMediaQuery("(min-width: 1024px)");
  const [taskType, setTaskType] = useState<WritingTaskType>(selectedQuestion?.task ?? "task2");
  const [essayType, setEssayType] = useState<EssayType>((selectedQuestion?.type as EssayType | undefined) ?? "opinion");
  const [question, setQuestion] = useState<string>(selectedQuestion?.prompt ?? "");
  const [viewMode, setViewMode] = useState<EssayViewMode>(readEssayViewMode);
  const [sections, setSections] = useState<EssaySection[]>(() => {
    const task = selectedQuestion?.task ?? "task2";
    return convertSections(initialSections?.length ? initialSections : getDefaultSections(task), viewMode, task);
  });
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [isFetchingSample, setIsFetchingSample] = useState(false);
  const [timeUpDialogOpen, setTimeUpDialogOpen] = useState(false);
  const [timeUpAcknowledged, setTimeUpAcknowledged] = useState(false);
  const [guideCollapsed, setGuideCollapsed] = useState(false);
  const [collocationsCollapsed, setCollocationsCollapsed] = useState(false);
  const [openSheet, setOpenSheet] = useState<SideColumn | null>(null);
  const guidePanelRef = useRef<ImperativePanelHandle>(null);
  const collocationsPanelRef = useRef<ImperativePanelHandle>(null);
  const timeUpReturnFocus = useReturnFocus();
  const sheetReturnFocus = useReturnFocus();
  const userSectionsSnapshot = useRef<EssaySection[] | null>(null);
  const lastViewChange = useRef<{ before: EssaySection[]; after: EssaySection[] } | null>(null);
  const sampleRequestId = useRef(0);
  const essayContent = joinEssaySections(sections);
  useOpenEditor([essayContent]);
  // Sticky: clearing the text to start over must not swap the editor for the quota screen.
  const hasHadDraft = useRef(false);
  if (essayContent) hasHadDraft.current = true;

  useEffect(() => {
    if (!selectedQuestion) return;
    setTaskType(selectedQuestion.task);
    setEssayType(selectedQuestion.type as EssayType);
    setQuestion(selectedQuestion.prompt);
    setSections(convertSections(getDefaultSections(selectedQuestion.task), viewMode, selectedQuestion.task));
    setIsSampleMode(false);
    setIsFetchingSample(false);
    setTimeUpDialogOpen(false);
    setTimeUpAcknowledged(false);
    userSectionsSnapshot.current = null;
    lastViewChange.current = null;
    sampleRequestId.current += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedQuestion?.id]);

  useEffect(() => {
    setTimeUpDialogOpen(false);
    setTimeUpAcknowledged(false);
  }, [taskType]);

  useEffect(() => {
    if (initialSections && initialSections.length > 0) {
      setSections(convertSections(initialSections, viewMode, selectedQuestion?.task ?? "task2"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setOpenSheet(null);
  }, [isLg]);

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
    setSections(convertSections(getDefaultSections(nextTaskType), viewMode, nextTaskType));
    lastViewChange.current = null;
  };

  const buildEssayPayload = ({ allowIncomplete }: BuildEssayPayloadOptions): EssaySubmissionPayload | null => {
    if (!question.trim()) return null;
    if (!allowIncomplete && !essayContent) return null;

    setRevisionContent(essayContent, sections);

    return {
      task: taskType,
      type: essayType,
      content: essayContent,
      question,
      ...(selectedQuestion && selectedQuestion.id !== "custom" && { questionId: selectedQuestion.id }),
    };
  };

  const draftBlockedReason = isGrading
    ? null
    : getSubmitBlockedReason(t, i18n.language, { isTooLong: isEssayTooLong(essayContent), quotaResetAt });
  const submitBlockedReason = isSampleMode ? t('sampleModeSubmitHint') : draftBlockedReason;

  const handleSubmit = () => {
    if (submitBlockedReason !== null) return;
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
    if (submitBlockedReason !== null) return;

    setTimeUpAcknowledged(true);
    setTimeUpDialogOpen(false);
    setOpenSheet(null);

    const payload = buildEssayPayload({ allowIncomplete: true });
    if (!payload) return;

    onSubmit(payload);
  };

  const handleSectionsChange = (nextSections: EssaySection[]) => {
    setSections(nextSections);
    onSectionsChange?.(nextSections);
  };

  const handleViewModeChange = (nextMode: EssayViewMode) => {
    const last = lastViewChange.current;
    // Text that did not change goes back into the boxes it came from, which splitting it again could not tell.
    const nextSections = last && haveSameContents(sections, last.after)
      ? last.before
      : convertSections(sections, nextMode, taskType);
    lastViewChange.current = { before: sections, after: nextSections };
    setViewMode(nextMode);
    saveEssayViewMode(nextMode);
    handleSectionsChange(nextSections);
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

  const totalWords = sections.reduce((sum, section) => sum + countEssayWords(section.content), 0);
  const draftHint = isGrading ? null : getDraftHint();

  function getDraftHint(): string | null {
    if (!question.trim()) return t('studio:submit.missingQuestion');
    // Fixed text: a live count here would be read out on every word.
    if (totalWords < MINIMUM_WORDS_TO_SUBMIT) return t('studio:submit.minWords', { minimum: MINIMUM_WORDS_TO_SUBMIT });
    return null;
  }

  const displayQuestion = selectedQuestion ?? (question
    ? { id: "custom", task: taskType, type: essayType, title: "Custom", prompt: question }
    : null);

  // Viewport ≥1024 shares one layout; concrete Mini/Air/Pro widths live in helper tests.
  const layout = getEssaySubmissionLayout({
    width: isLg ? 1024 : 1023,
    isCustomQuestion,
  });
  const timerResetKey = `${selectedQuestion?.id ?? "manual"}:${isRevision ? "revision" : "draft"}`;

  const heading = (
    <h1 className="sr-only">
      {isCustomQuestion ? t('studio:title') : t('studio:titleWithQuestion')}
      {!isCustomQuestion && <span lang="en">{selectedQuestion.title}</span>}
    </h1>
  );

  if (quotaResetAt !== undefined && !isGrading && !hasHadDraft.current) {
    return (
      <>
        {heading}
        <QuotaBlockedView resetAt={quotaResetAt} />
      </>
    );
  }

  // One pair of buttons at every width: beside the editor they fold a column, below 1024 they open a sheet.
  const toggleSideColumn = (column: SideColumn, event: MouseEvent<HTMLButtonElement>) => {
    if (!isLg) {
      // Safari does not focus a clicked button, and the sheet hands focus back to it.
      event.currentTarget.focus();
      setOpenSheet(column);
      return;
    }
    const panel = (column === "guide" ? guidePanelRef : collocationsPanelRef).current;
    if (panel?.isCollapsed()) panel.expand();
    else panel?.collapse();
  };
  const sideToggleProps = (column: SideColumn, collapsed: boolean) => ({
    type: "button" as const,
    size: "sm" as const,
    variant: isLg && !collapsed ? ("soft" as const) : ("outline" as const),
    "aria-expanded": isLg ? !collapsed : openSheet === column,
    "aria-haspopup": isLg ? undefined : ("dialog" as const),
    onClick: (event: MouseEvent<HTMLButtonElement>) => toggleSideColumn(column, event),
  });
  const guidePanel = <WritingGuidePanel question={displayQuestion as WritingQuestion | null} />;
  const collocationsPanel = <CollocationSuggestionsPanel question={displayQuestion as WritingQuestion | null} />;

  return (
    <div className={cn("relative flex h-full w-full flex-col overflow-hidden", editorClassName)}>
      {heading}
      {!hideWritingTimer && (
        <AlertDialog open={timeUpDialogOpen} onOpenChange={handleTimeUpDialogOpenChange}>
          <AlertDialogContent {...timeUpReturnFocus}>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('timeUpDialog.title')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('timeUpDialog.description')}
                {submitBlockedReason !== null && (
                  <span className="mt-2 block text-danger-soft-foreground">{submitBlockedReason}</span>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={handleContinueWriting}>
                {t('timeUpDialog.continueWriting')}
              </AlertDialogCancel>
              <AlertDialogAction onClick={handleSubmitExpiredDraft} disabled={isGrading || submitBlockedReason !== null}>
                {t('timeUpDialog.submitNow')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {isGrading && <GradingInProgressOverlay />}

      <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-card px-4 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Button {...sideToggleProps("guide", guideCollapsed)}>
            <ListTree aria-hidden="true" />
            {t('studio:guide.toggle')}
          </Button>
          {!hasPreselectedQuestion && (
            <div className="flex items-center gap-2">
              <Select value={taskType} onValueChange={handleTaskTypeChange} disabled={isGrading}>
                <SelectTrigger className="h-9 w-[120px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="task1">Task 1</SelectItem>
                  <SelectItem value="task2">Task 2</SelectItem>
                </SelectContent>
              </Select>

              {taskType === "task2" && (
                <Select value={essayType} onValueChange={(value) => setEssayType(value as EssayType)} disabled={isGrading}>
                  <SelectTrigger className="h-9 w-[160px] text-xs">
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
            <div className="flex items-center gap-2">
              <Badge variant="brand">
                {getTaskLabel(taskType)}
              </Badge>
              <Badge variant="outline">
                {getTypeLabel(essayType)}
              </Badge>
            </div>
          )}
          {showSampleSwitch && (
            <div
              className={cn(
                "flex h-9 min-w-0 items-center gap-2 rounded-md px-2.5 text-muted-foreground",
                isSampleMode && "bg-brand-soft text-brand-soft-foreground",
              )}
            >
              <Switch
                id="sample-mode"
                checked={isSampleMode}
                disabled={isFetchingSample || isGrading}
                onCheckedChange={handleSampleToggle}
              />
              <label
                htmlFor="sample-mode"
                className="flex cursor-pointer select-none items-center gap-1.5 text-xs font-medium"
              >
                {isFetchingSample && <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />}
                <span className="truncate">{isFetchingSample ? t('sampleLoading') : t('sampleMode')}</span>
              </label>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">
          {!hideWritingTimer && (
            <WritingTimer
              taskType={taskType}
              resetKey={timerResetKey}
              onTimeUp={handleTimeUp}
            />
          )}
          {!isSampleMode && <EssayLengthNotice content={essayContent} />}
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {t('wordCountShort', { count: totalWords })}
          </span>
          {!isCustomQuestion && (
            <Button {...sideToggleProps("collocations", collocationsCollapsed)}>
              <Quote aria-hidden="true" />
              {t('studio:collocations.toggle')}
            </Button>
          )}
        </div>
      </div>

      {/* The editor keeps its place in this tree at every width, so resizing never remounts a draft. */}
      <div className="min-h-0 flex-1">
        <ResizablePanelGroup direction="horizontal">
          {layout.showGuide && (
            <>
              <StudioSideColumn
                id="guide"
                order={1}
                side="left"
                title={t('studio:guide.title')}
                defaultSize={layout.guideDefaultSize}
                collapsed={guideCollapsed}
                onCollapsedChange={setGuideCollapsed}
                panelRef={guidePanelRef}
              >
                {guidePanel}
              </StudioSideColumn>
              <ResizableHandle withHandle aria-label={t('studio:guide.resize')} />
            </>
          )}

          <ResizablePanel id="editor" order={2} defaultSize={layout.editorDefaultSize} minSize={40}>
            <section aria-label={t('studio:editorLabel')} className="h-full min-w-0 overflow-y-auto px-4 py-6">
              {/* The model answer always shows its parts, so there is nothing to choose then. */}
              {!isSampleMode && (
                <div className="mx-auto mb-3 flex w-full max-w-[760px] justify-end">
                  <EssayViewModeToggle value={viewMode} onChange={handleViewModeChange} disabled={isGrading} />
                </div>
              )}
              <StructuredEssayForm
                taskType={taskType}
                sections={sections}
                onChange={handleSectionsChange}
                readOnly={isGrading || isSampleMode}
                highlightCollocations={isSampleMode ? highlightItems : undefined}
              />
              {isGrading && <GradingResultsSkeleton />}
            </section>
          </ResizablePanel>

          {layout.showCollocations && (
            <>
              <ResizableHandle withHandle aria-label={t('studio:collocations.resize')} />
              <StudioSideColumn
                id="collocations"
                order={3}
                side="right"
                title={t('studio:collocations.title')}
                defaultSize={layout.collocationDefaultSize}
                collapsed={collocationsCollapsed}
                onCollapsedChange={setCollocationsCollapsed}
                panelRef={collocationsPanelRef}
              >
                {collocationsPanel}
              </StudioSideColumn>
            </>
          )}
        </ResizablePanelGroup>
      </div>

      {!hideSubmitButton && (
        // Side padding keeps the hint clear of the floating feedback button.
        <div className="flex shrink-0 border-t bg-card px-4 py-3 pr-20 sm:pr-44 lg:justify-center lg:pl-44">
          <EssaySubmitAction
            isGrading={isGrading}
            blockedReason={submitBlockedReason}
            draftHint={draftHint}
            onSubmit={handleSubmit}
          />
        </div>
      )}

      {([
        { column: "guide", side: "left", title: t('studio:guide.title'), panel: guidePanel },
        { column: "collocations", side: "right", title: t('studio:collocations.title'), panel: collocationsPanel },
      ] as const).map(({ column, side, title, panel }) => (
        <Sheet
          key={column}
          open={!isLg && openSheet === column}
          onOpenChange={(open) => setOpenSheet(open ? column : null)}
        >
          <SheetContent
            {...sheetReturnFocus}
            side={side}
            aria-describedby={undefined}
            className="w-[360px] max-w-[85vw] gap-0 p-0 sm:max-w-[360px]"
          >
            <SheetHeader className="shrink-0 border-b">
              <SheetTitle>{title}</SheetTitle>
            </SheetHeader>
            <div className="min-h-0 flex-1">{panel}</div>
          </SheetContent>
        </Sheet>
      ))}
    </div>
  );
}
