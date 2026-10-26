import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ArrowRight, FileText, ListChecks, Loader2, AlertCircle } from "lucide-react";
import { getTaskLabel, getTypeLabel } from "@writebuddy/contracts";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { writingQuestionsQueryOptions } from "../server-state-query-options";
import { FullTestSetup } from "./full-test-setup";
import { CustomQuestionSetup } from "./custom-question-setup";
import type { EssaySubmissionPayload } from "../app-flow-store";
import type { CustomQuestionFormState, QuestionSelectionTab } from "../revision-flow";
import { FALLBACK_TASK1_QUESTIONS, FALLBACK_TASK2_QUESTIONS, type WritingQuestion, type WritingTaskType } from "./writing-questions";

export type { QuestionSelectionTab } from "../revision-flow";

interface QuestionSelectionProps {
  onSelectQuestion: (question: WritingQuestion) => void;
  onStartFullTest: (task1Question: WritingQuestion, task2Question: WritingQuestion) => void;
  onSubmitCustomEssay: (essay: EssaySubmissionPayload) => void;
  onSubmitCustomEssayWithFile: (essay: Omit<EssaySubmissionPayload, "content">, file: File) => void;
  isCustomGrading?: boolean;
  defaultTab?: QuestionSelectionTab;
  customQuestionFormState: CustomQuestionFormState;
  isCustomRevision: boolean;
}

const PAGE_SIZE = 12;
const QUESTION_TASK_TABS: Array<{ value: WritingTaskType; label: string }> = [
  { value: "task1", label: "Task 1" },
  { value: "task2", label: "Task 2" },
];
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
  defaultTab,
  customQuestionFormState,
  isCustomRevision,
}: QuestionSelectionProps) {
  const { t } = useTranslation("common");
  const [activeTab, setActiveTab] = useState<QuestionSelectionTab>(defaultTab ?? "task1");
  const [activeType, setActiveType] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const questionTask: WritingTaskType = activeTab === "task2" ? "task2" : "task1";
  const isQuestionTab = activeTab === "task1" || activeTab === "task2";
  const questionsQuery = useQuery({
    ...writingQuestionsQueryOptions({
      task: questionTask,
      type: activeType ?? undefined,
      limit: PAGE_SIZE,
      offset,
    }),
    enabled: isQuestionTab,
  });

  useEffect(() => {
    setActiveTab(defaultTab ?? "task1");
    setActiveType(null);
    setOffset(0);
  }, [defaultTab]);

  function handleTabChange(tab: string) {
    setActiveTab(tab as QuestionSelectionTab);
    setActiveType(null);
    setOffset(0);
  }

  function handleTypeFilter(type: string | null) {
    setActiveType(type);
    setOffset(0);
  }

  const displayQuestions = questionsQuery.data?.items ?? [];
  const total = questionsQuery.data?.total ?? 0;
  const showPagination = total > PAGE_SIZE;
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const activeTypes = TASK_TYPES_BY_TASK[questionTask];
  const fallbackQuestions = FALLBACK_QUESTIONS_BY_TASK[questionTask];
  const error = questionsQuery.isError ? t("questions.error") : null;
  const activeSection =
    activeTab === "full-test" ? "fullTest" : activeTab === "custom" ? "customQuestion" : "questions";
  const questionTabContentProps = {
    types: activeTypes,
    activeType,
    onFilter: handleTypeFilter,
    loading: questionsQuery.isPending,
    error,
    questions: displayQuestions,
    fallbackQuestions,
    total,
    showPagination,
    currentPage,
    totalPages,
    onPrev: () => setOffset((currentOffset) => Math.max(0, currentOffset - PAGE_SIZE)),
    onNext: () => setOffset((currentOffset) => currentOffset + PAGE_SIZE),
    onSelect: onSelectQuestion,
  };

  return (
    <section
      className="mx-auto w-full max-w-5xl space-y-6"
      aria-labelledby="question-selection-title"
      data-testid="question-selection"
      data-active-tab={activeTab}
    >
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
          <ListChecks className="size-4 text-primary" aria-hidden="true" />
          {t(`${activeSection}.badge`)}
        </div>
        <div className="max-w-3xl space-y-2">
          <h2 id="question-selection-title" className="text-2xl font-bold md:text-3xl">{t(`${activeSection}.title`)}</h2>
          <p className="text-muted-foreground">{t(`${activeSection}.subtitle`)}</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="grid h-auto w-full grid-cols-4 gap-1 p-1" data-testid="question-tabs">
          {QUESTION_TASK_TABS.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              data-testid="question-tab"
              data-tab-value={tab.value}
              className="px-2 py-2 text-sm font-semibold sm:px-8 sm:text-base"
            >
              {tab.label}
            </TabsTrigger>
          ))}
          <TabsTrigger
            value="full-test"
            data-testid="question-tab"
            data-tab-value="full-test"
            className="px-2 py-2 text-sm font-semibold sm:px-8 sm:text-base"
          >
            {t("fullTest.tab")}
          </TabsTrigger>
          <TabsTrigger
            value="custom"
            data-testid="question-tab"
            data-tab-value="custom"
            className="px-2 py-2 text-sm font-semibold sm:px-8 sm:text-base"
          >
            {t("customQuestion.tab")}
          </TabsTrigger>
        </TabsList>

        {QUESTION_TASK_TABS.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="mt-4 space-y-4">
            <QuestionTabContent {...questionTabContentProps} />
          </TabsContent>
        ))}

        <TabsContent value="full-test" className="mt-4 space-y-4" data-testid="full-test-panel">
          <FullTestSetup onStart={onStartFullTest} />
        </TabsContent>

        <TabsContent value="custom" className="mt-4" data-testid="custom-question-panel">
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
    </section>
  );
}

function QuestionTabContent({
  types, activeType, onFilter, loading, error, questions, fallbackQuestions, total,
  showPagination, currentPage, totalPages, onPrev, onNext, onSelect,
}: {
  types: string[]; activeType: string | null; onFilter: (t: string | null) => void;
  loading: boolean; error: string | null;
  questions: WritingQuestion[]; fallbackQuestions: WritingQuestion[]; total: number;
  showPagination: boolean; currentPage: number; totalPages: number;
  onPrev: () => void; onNext: () => void; onSelect: (q: WritingQuestion) => void;
}) {
  // Exposed so agents can wait for a settled list instead of guessing from spinners.
  const listState = loading ? "loading" : error ? "error" : questions.length === 0 ? "empty" : "ready";

  return (
    <>
      <QuestionTypeFilter types={types} activeType={activeType} onFilter={onFilter} />
      <div
        className="space-y-4"
        data-testid="question-list"
        data-agent-state={listState}
        data-total={error ? fallbackQuestions.length : total}
        aria-busy={loading}
      >
        {loading && <LoadingState />}
        {error && (
          <>
            <ErrorState message={error} />
            <QuestionGrid questions={fallbackQuestions} onSelect={onSelect} />
          </>
        )}
        {!loading && !error && (
          <>
            <QuestionGrid questions={questions} onSelect={onSelect} />
            {showPagination && (
              <PaginationControls
                currentPage={currentPage}
                totalPages={totalPages}
                onPrev={onPrev}
                onNext={onNext}
              />
            )}
          </>
        )}
      </div>
    </>
  );
}

function QuestionTypeFilter({ types, activeType, onFilter }: { types: string[]; activeType: string | null; onFilter: (t: string | null) => void }) {
  const { t } = useTranslation('common');
  return (
    <div className="flex flex-wrap gap-2" role="group" data-testid="question-type-filters">
      <button
        type="button"
        onClick={() => onFilter(null)}
        aria-pressed={!activeType}
        data-testid="question-type-filter"
        data-filter-value="all"
        className={`rounded-full border px-3 py-1 text-sm transition ${!activeType ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
      >
        {t('questions.all')}
      </button>
      {types.map((type) => (
        <button
          key={type}
          type="button"
          onClick={() => onFilter(type)}
          aria-pressed={activeType === type}
          data-testid="question-type-filter"
          data-filter-value={type}
          className={`rounded-full border px-3 py-1 text-sm transition ${activeType === type ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
        >
          {getTypeLabel(type)}
        </button>
      ))}
    </div>
  );
}

function WritingCard({ question, onSelect }: { question: WritingQuestion; onSelect: (q: WritingQuestion) => void }) {
  const { t } = useTranslation('common');
  return (
    <button
      type="button"
      onClick={() => onSelect(question)}
      data-testid="question-card"
      data-question-id={question.id}
      data-question-task={question.task}
      data-question-type={question.type}
      className="group flex w-full flex-col justify-between rounded-lg border bg-card p-5 text-left shadow-sm transition hover:border-primary hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <span className="min-w-0 space-y-3 overflow-hidden">
        <span className="flex flex-wrap items-center gap-2">
          <Badge>{getTaskLabel(question.task)}</Badge>
          <Badge variant="outline">{getTypeLabel(question.type)}</Badge>
        </span>
        {question.imageUrl && (
          <img
            src={question.imageUrl}
            alt={question.title}
            className="h-32 w-full rounded-md border object-cover"
            loading="lazy"
          />
        )}
        <span className="block min-w-0">
          <span className="block text-lg font-semibold line-clamp-2" data-testid="question-card-title">{question.title}</span>
        </span>
      </span>
      <span className="mt-4 flex items-center gap-2 text-sm font-medium text-primary">
        <FileText className="size-4" aria-hidden="true" />
        {t('questions.selectQuestion')}
        <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </button>
  );
}

export function QuestionGrid({ questions, onSelect }: { questions: WritingQuestion[]; onSelect: (q: WritingQuestion) => void }) {
  const { t } = useTranslation('common');
  if (questions.length === 0) {
    return <p className="py-8 text-center text-muted-foreground" data-testid="question-list-empty">{t('questions.noResults')}</p>;
  }

  return (
    <ul className="grid grid-cols-1 gap-4 lg:grid-cols-3" data-testid="question-grid">
      {questions.map((question) => (
        <li key={question.id} className="flex">
          <WritingCard question={question} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}

function PaginationControls({ currentPage, totalPages, onPrev, onNext }: { currentPage: number; totalPages: number; onPrev: () => void; onNext: () => void }) {
  const { t } = useTranslation('common');
  return (
    <nav
      className="flex items-center justify-center gap-4 pt-2"
      aria-label={t('pagination.page', { current: currentPage, total: totalPages })}
      data-testid="question-pagination"
      data-current-page={currentPage}
      data-total-pages={totalPages}
    >
      <button type="button" onClick={onPrev} disabled={currentPage <= 1} data-testid="pagination-prev" className="rounded-md border px-4 py-2 text-sm disabled:opacity-40">
        {t('pagination.previous')}
      </button>
      <span className="text-sm text-muted-foreground" aria-live="polite">{t('pagination.page', { current: currentPage, total: totalPages })}</span>
      <button type="button" onClick={onNext} disabled={currentPage >= totalPages} data-testid="pagination-next" className="rounded-md border px-4 py-2 text-sm disabled:opacity-40">
        {t('pagination.next')}
      </button>
    </nav>
  );
}

function LoadingState() {
  const { t } = useTranslation('common');
  return (
    <div className="flex items-center justify-center py-12" role="status" data-testid="question-list-loading">
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
      <span className="ml-2 text-muted-foreground">{t('questions.loading')}</span>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div
      className="flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/5 p-4 text-sm text-destructive"
      role="alert"
      data-testid="question-list-error"
    >
      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
      {message}
    </div>
  );
}
