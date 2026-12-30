import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertCircle, ArrowRight, Eye } from "lucide-react";
import { getTaskLabel, getTypeLabel } from "@writebuddy/contracts";
import { writingQuestionsQueryOptions } from "../server-state-query-options";
import type { EssaySubmissionPayload } from "../app-flow-store";
import type { CustomQuestionFormState, QuestionSelectionTab } from "../revision-flow";
import { CustomQuestionSetup } from "./custom-question-setup";
import { EmptyState } from "./empty-state";
import { FullTestSetup } from "./full-test-setup";
import { useProductDeviceState } from "./product-device-guard";
import { QuestionImage, QuestionPreviewDialog } from "./question-preview-dialog";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { cn } from "./ui/utils";
import { FALLBACK_TASK1_QUESTIONS, FALLBACK_TASK2_QUESTIONS, type WritingQuestion, type WritingTaskType } from "./writing-questions";

export type { QuestionSelectionTab } from "../revision-flow";

interface QuestionSelectionProps {
  onSelectQuestion: (question: WritingQuestion) => void;
  onStartFullTest: (task1Question: WritingQuestion, task2Question: WritingQuestion) => void;
  onSubmitCustomEssay: (essay: EssaySubmissionPayload) => void;
  onSubmitCustomEssayWithFile: (essay: Omit<EssaySubmissionPayload, "content">, file: File) => void;
  isCustomGrading?: boolean;
  /** The tab named in the URL. Without one, the last question list the learner looked at is shown. */
  urlTab?: QuestionSelectionTab;
  onTabChange: (tab: QuestionSelectionTab) => void;
  customQuestionFormState: CustomQuestionFormState;
  isCustomRevision: boolean;
}

const PAGE_SIZE = 12;
const QUESTION_TASKS: WritingTaskType[] = ["task1", "task2"];
const TASK_TYPES_BY_TASK: Record<WritingTaskType, string[]> = {
  task1: ["bar chart", "line graph", "pie chart", "table", "map", "process", "mixed"],
  task2: [
    "agree or disagree",
    "discussion",
    "causes, problems and solutions",
    "advantages and disadvantages",
    "two-part question",
    "positive or negative development",
  ],
};
const FALLBACK_QUESTIONS_BY_TASK: Record<WritingTaskType, WritingQuestion[]> = {
  task1: FALLBACK_TASK1_QUESTIONS,
  task2: FALLBACK_TASK2_QUESTIONS,
};

export function QuestionSelection({
  onSelectQuestion,
  onStartFullTest,
  onSubmitCustomEssay,
  onSubmitCustomEssayWithFile,
  isCustomGrading = false,
  urlTab,
  onTabChange,
  customQuestionFormState,
  isCustomRevision,
}: QuestionSelectionProps) {
  const { t } = useTranslation("questions");
  const [listTask, setListTask] = useState<WritingTaskType>("task1");
  const activeTab = urlTab ?? listTask;

  function handleTabChange(value: string) {
    // Leaving the custom tab unmounts its form, which would drop the essay being graded.
    if (isCustomGrading) return;
    const tab = value as QuestionSelectionTab;
    if (tab === "task1" || tab === "task2") setListTask(tab);
    onTabChange(tab);
  }

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="gap-5">
      <TabsList aria-label={t("tabs.label")} className="w-full sm:w-fit">
        {QUESTION_TASKS.map((task) => (
          <TabsTrigger key={task} value={task}>{getTaskLabel(task)}</TabsTrigger>
        ))}
        <TabsTrigger value="full-test">{t("tabs.fullTest")}</TabsTrigger>
        <TabsTrigger value="custom">{t("tabs.custom")}</TabsTrigger>
      </TabsList>

      {QUESTION_TASKS.map((task) => (
        <TabsContent key={task} value={task}>
          <QuestionList task={task} onSelect={onSelectQuestion} onWriteYourOwn={() => handleTabChange("custom")} />
        </TabsContent>
      ))}

      <TabsContent value="full-test">
        <FullTestSetup onStart={onStartFullTest} />
      </TabsContent>

      <TabsContent value="custom">
        <CustomQuestionSetup
          key={isCustomRevision ? "revision" : "fresh"}
          onSubmit={onSubmitCustomEssay}
          onSubmitWithFile={onSubmitCustomEssayWithFile}
          isGrading={isCustomGrading}
          initialState={customQuestionFormState}
          isRevision={isCustomRevision}
        />
      </TabsContent>
    </Tabs>
  );
}

function QuestionList({
  task,
  onSelect,
  onWriteYourOwn,
}: {
  task: WritingTaskType;
  onSelect: (question: WritingQuestion) => void;
  onWriteYourOwn: () => void;
}) {
  const { t } = useTranslation(["questions", "shell"]);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const { data, isPending, isError, isFetching, refetch } = useQuery(
    writingQuestionsQueryOptions({ task, type: activeType ?? undefined, limit: PAGE_SIZE, offset }),
  );

  function handleTypeFilter(type: string | null) {
    setActiveType(type);
    setOffset(0);
  }

  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <QuestionTypeFilter types={TASK_TYPES_BY_TASK[task]} activeType={activeType} onFilter={handleTypeFilter} />

      {isPending ? (
        <QuestionGridSkeleton hasImages={task === "task1"} />
      ) : isError ? (
        <>
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              {t("list.error")}
              <Button type="button" variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
                {t("shell:retry")}
              </Button>
            </AlertDescription>
          </Alert>
          <QuestionGrid questions={FALLBACK_QUESTIONS_BY_TASK[task]} onSelect={onSelect} />
        </>
      ) : data.items.length === 0 ? (
        <EmptyState
          title={t("list.emptyTitle")}
          description={activeType ? t("list.emptyFiltered") : t("list.emptyAll")}
          action={
            activeType ? (
              <Button type="button" variant="outline" onClick={() => handleTypeFilter(null)}>{t("list.showAll")}</Button>
            ) : (
              <Button type="button" onClick={onWriteYourOwn}>{t("writeYourOwn")}</Button>
            )
          }
        />
      ) : (
        <QuestionGrid questions={data.items} onSelect={onSelect} />
      )}

      {total > PAGE_SIZE ? (
        <PaginationControls
          currentPage={Math.floor(offset / PAGE_SIZE) + 1}
          totalPages={Math.ceil(total / PAGE_SIZE)}
          onPrev={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
          onNext={() => setOffset((current) => current + PAGE_SIZE)}
        />
      ) : null}
    </div>
  );
}

function QuestionTypeFilter({
  types,
  activeType,
  onFilter,
}: {
  types: string[];
  activeType: string | null;
  onFilter: (type: string | null) => void;
}) {
  const { t } = useTranslation("questions");

  return (
    <div role="group" aria-label={t("filter.label")} className="flex flex-wrap gap-2">
      {[null, ...types].map((type) => (
        <button
          key={type ?? "all"}
          type="button"
          aria-pressed={activeType === type}
          onClick={() => onFilter(type)}
          className={cn(
            "rounded-full border px-3 py-1.5 text-[0.78125rem] leading-4 font-semibold transition-colors duration-150 pointer-coarse:min-h-11",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            activeType === type
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border-strong bg-card text-muted-foreground hover:border-primary hover:text-foreground",
          )}
        >
          {type === null ? t("filter.all") : getTypeLabel(type)}
        </button>
      ))}
    </div>
  );
}

const GRID_CLASS = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3";

export function QuestionGrid({
  questions,
  onSelect,
}: {
  questions: WritingQuestion[];
  onSelect: (question: WritingQuestion) => void;
}) {
  const canWriteHere = useProductDeviceState() === "supported";
  const [previewed, setPreviewed] = useState<WritingQuestion | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  function handlePreview(question: WritingQuestion) {
    setPreviewed(question);
    setIsPreviewOpen(true);
  }

  return (
    <>
      <ul className={GRID_CLASS}>
        {questions.map((question) => (
          <QuestionCard
            key={question.id}
            question={question}
            canWriteHere={canWriteHere}
            onOpen={canWriteHere ? onSelect : handlePreview}
          />
        ))}
      </ul>
      <QuestionPreviewDialog question={previewed} open={isPreviewOpen} onOpenChange={setIsPreviewOpen} />
    </>
  );
}

function QuestionCard({
  question,
  canWriteHere,
  onOpen,
}: {
  question: WritingQuestion;
  canWriteHere: boolean;
  onOpen: (question: WritingQuestion) => void;
}) {
  const { t } = useTranslation("questions");
  const titleId = useId();

  return (
    <li className="relative flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-primary hover:shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="brand">{getTaskLabel(question.task)}</Badge>
        <Badge variant="outline">{getTypeLabel(question.type)}</Badge>
      </div>
      {question.task === "task1" && question.imageUrl ? (
        <QuestionImage src={question.imageUrl} title={question.title} className="h-32 object-cover" />
      ) : null}
      <div className="min-w-0 space-y-1">
        <h2 id={titleId} lang="en" className="line-clamp-2 text-[0.9375rem] leading-5.5 font-semibold">
          {question.title}
        </h2>
        <p lang="en" className="line-clamp-3 text-sm leading-5.5 text-muted-foreground">{question.prompt}</p>
      </div>
      {/* `static` lets the button's own ::after cover the card, so the whole card is one target. */}
      <Button
        type="button"
        variant={canWriteHere ? "soft" : "outline"}
        aria-describedby={titleId}
        onClick={() => onOpen(question)}
        className="static mt-auto w-fit after:absolute after:inset-0 after:rounded-xl"
      >
        {canWriteHere ? null : <Eye aria-hidden="true" />}
        {canWriteHere ? t("card.start") : t("card.view")}
        {canWriteHere ? <ArrowRight aria-hidden="true" /> : null}
      </Button>
    </li>
  );
}

function PaginationControls({
  currentPage,
  totalPages,
  onPrev,
  onNext,
}: {
  currentPage: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation(["questions", "common"]);

  return (
    <nav aria-label={t("list.pages")} className="flex items-center justify-center gap-4 pt-1">
      <Button type="button" variant="outline" onClick={onPrev} disabled={currentPage <= 1}>
        {t("common:pagination.previous")}
      </Button>
      <span role="status" className="text-sm text-muted-foreground tabular-nums">
        {t("common:pagination.page", { current: currentPage, total: totalPages })}
      </span>
      <Button type="button" variant="outline" onClick={onNext} disabled={currentPage >= totalPages}>
        {t("common:pagination.next")}
      </Button>
    </nav>
  );
}

function QuestionGridSkeleton({ hasImages }: { hasImages: boolean }) {
  const { t } = useTranslation("questions");

  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{t("list.loading")}</span>
      <div aria-hidden="true" className={GRID_CLASS}>
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs">
            <Skeleton className="h-6 w-36 rounded-full" />
            {hasImages ? <Skeleton className="h-32 w-full rounded-lg" /> : null}
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-9.5 w-36" />
          </div>
        ))}
      </div>
    </div>
  );
}
