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
import { FALLBACK_TASK1_QUESTIONS, FALLBACK_TASK2_QUESTIONS, type WritingQuestion, type WritingTaskType } from "./writing-questions";

export type QuestionSelectionTab = WritingTaskType | "full-test" | "custom";

interface QuestionSelectionProps {
  onSelectQuestion: (question: WritingQuestion) => void;
  onStartFullTest: (task1Question: WritingQuestion, task2Question: WritingQuestion) => void;
  defaultTab?: QuestionSelectionTab;
}

const PAGE_SIZE = 12;
const TASK1_TYPES = ['bar chart', 'line graph', 'pie chart', 'table', 'map', 'process', 'mixed'];
const TASK2_TYPES = ['agree or disagree', 'discussion', 'causes, problems and solutions', 'advantages and disadvantages', 'two-part question', 'positive or negative development'];

export function QuestionSelection({ onSelectQuestion, onStartFullTest, defaultTab }: QuestionSelectionProps) {
  const { t } = useTranslation('common');
  const [activeTask, setActiveTask] = useState<QuestionSelectionTab>(defaultTab ?? "task1");
  const [activeType, setActiveType] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const queryTask = (activeTask === "full-test" || activeTask === "custom") ? "task1" : activeTask;
  const questionsQuery = useQuery({
    ...writingQuestionsQueryOptions({
    task: queryTask,
    type: activeType ?? undefined,
    limit: PAGE_SIZE,
    offset,
    }),
    enabled: activeTask !== "full-test" && activeTask !== "custom",
  });

  useEffect(() => {
    setActiveTask(defaultTab ?? "task1");
    setActiveType(null);
    setOffset(0);
  }, [defaultTab]);

  function handleTaskChange(task: string) {
    setActiveTask(task as QuestionSelectionTab);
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
  const activeTypes = queryTask === "task1" ? TASK1_TYPES : TASK2_TYPES;
  const fallbackQuestions = queryTask === "task1" ? FALLBACK_TASK1_QUESTIONS : FALLBACK_TASK2_QUESTIONS;
  const error = questionsQuery.isError
    ? t('questions.error')
    : null;
  const isFullTestTab = activeTask === "full-test";
  const isCustomTab = activeTask === "custom";

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
          <ListChecks className="size-4 text-primary" />
          {t(isFullTestTab ? 'fullTest.badge' : isCustomTab ? 'customQuestion.badge' : 'questions.badge')}
        </div>
        <div className="max-w-3xl space-y-2">
          <h2 className="text-2xl font-bold md:text-3xl">
            {t(isFullTestTab ? 'fullTest.title' : isCustomTab ? 'customQuestion.title' : 'questions.title')}
          </h2>
          <p className="text-muted-foreground">
            {t(isFullTestTab ? 'fullTest.subtitle' : isCustomTab ? 'customQuestion.subtitle' : 'questions.subtitle')}
          </p>
        </div>
      </div>

      <Tabs value={activeTask} onValueChange={handleTaskChange}>
        <TabsList className="grid h-auto w-full grid-cols-4 gap-1 p-1">
          <TabsTrigger value="task1" className="px-2 py-2 text-sm font-semibold sm:px-8 sm:text-base">Task 1</TabsTrigger>
          <TabsTrigger value="task2" className="px-2 py-2 text-sm font-semibold sm:px-8 sm:text-base">Task 2</TabsTrigger>
          <TabsTrigger value="full-test" className="px-2 py-2 text-sm font-semibold sm:px-8 sm:text-base">{t('fullTest.tab')}</TabsTrigger>
          <TabsTrigger value="custom" className="px-2 py-2 text-sm font-semibold sm:px-8 sm:text-base">{t('customQuestion.tab')}</TabsTrigger>
        </TabsList>

        <TabsContent value="task1" className="mt-4 space-y-4">
          <QuestionTabContent
            types={activeTypes}
            activeType={activeType}
            onFilter={handleTypeFilter}
            loading={questionsQuery.isPending}
            error={error}
            questions={displayQuestions}
            fallbackQuestions={fallbackQuestions}
            showPagination={showPagination}
            currentPage={currentPage}
            totalPages={totalPages}
            onPrev={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            onNext={() => setOffset((o) => o + PAGE_SIZE)}
            onSelect={onSelectQuestion}
          />
        </TabsContent>

        <TabsContent value="task2" className="mt-4 space-y-4">
          <QuestionTabContent
            types={activeTypes}
            activeType={activeType}
            onFilter={handleTypeFilter}
            loading={questionsQuery.isPending}
            error={error}
            questions={displayQuestions}
            fallbackQuestions={fallbackQuestions}
            showPagination={showPagination}
            currentPage={currentPage}
            totalPages={totalPages}
            onPrev={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            onNext={() => setOffset((o) => o + PAGE_SIZE)}
            onSelect={onSelectQuestion}
          />
        </TabsContent>

        <TabsContent value="full-test" className="mt-4 space-y-4">
          <FullTestSetup onStart={onStartFullTest} />
        </TabsContent>

        <TabsContent value="custom" className="mt-4">
          <CustomQuestionSetup onStart={onSelectQuestion} />
        </TabsContent>
      </Tabs>
    </section>
  );
}

function QuestionTabContent({
  types, activeType, onFilter, loading, error, questions, fallbackQuestions,
  showPagination, currentPage, totalPages, onPrev, onNext, onSelect,
}: {
  types: string[]; activeType: string | null; onFilter: (t: string | null) => void;
  loading: boolean; error: string | null;
  questions: WritingQuestion[]; fallbackQuestions: WritingQuestion[];
  showPagination: boolean; currentPage: number; totalPages: number;
  onPrev: () => void; onNext: () => void; onSelect: (q: WritingQuestion) => void;
}) {
  return (
    <>
      <QuestionTypeFilter types={types} activeType={activeType} onFilter={onFilter} />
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
    </>
  );
}

function QuestionTypeFilter({ types, activeType, onFilter }: { types: string[]; activeType: string | null; onFilter: (t: string | null) => void }) {
  const { t } = useTranslation('common');
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => onFilter(null)}
        className={`rounded-full border px-3 py-1 text-sm transition ${!activeType ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
      >
        {t('questions.all')}
      </button>
      {types.map((type) => (
        <button
          key={type}
          type="button"
          onClick={() => onFilter(type)}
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
      className="group flex flex-col justify-between rounded-lg border bg-card p-5 text-left shadow-sm transition hover:border-primary hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
          <span className="block text-lg font-semibold line-clamp-2">{question.title}</span>
        </span>
      </span>
      <span className="mt-4 flex items-center gap-2 text-sm font-medium text-primary">
        <FileText className="size-4" />
        {t('questions.selectQuestion')}
        <ArrowRight className="size-4 transition group-hover:translate-x-1" />
      </span>
    </button>
  );
}

export function QuestionGrid({ questions, onSelect }: { questions: WritingQuestion[]; onSelect: (q: WritingQuestion) => void }) {
  const { t } = useTranslation('common');
  if (questions.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">{t('questions.noResults')}</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {questions.map((question) => (
        <WritingCard key={question.id} question={question} onSelect={onSelect} />
      ))}
    </div>
  );
}

function PaginationControls({ currentPage, totalPages, onPrev, onNext }: { currentPage: number; totalPages: number; onPrev: () => void; onNext: () => void }) {
  const { t } = useTranslation('common');
  return (
    <div className="flex items-center justify-center gap-4 pt-2">
      <button type="button" onClick={onPrev} disabled={currentPage <= 1} className="rounded-md border px-4 py-2 text-sm disabled:opacity-40">
        {t('pagination.previous')}
      </button>
      <span className="text-sm text-muted-foreground">{t('pagination.page', { current: currentPage, total: totalPages })}</span>
      <button type="button" onClick={onNext} disabled={currentPage >= totalPages} className="rounded-md border px-4 py-2 text-sm disabled:opacity-40">
        {t('pagination.next')}
      </button>
    </div>
  );
}

function LoadingState() {
  const { t } = useTranslation('common');
  return (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="size-6 animate-spin text-primary" />
      <span className="ml-2 text-muted-foreground">{t('questions.loading')}</span>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/5 p-4 text-sm text-destructive">
      <AlertCircle className="size-4 shrink-0" />
      {message}
    </div>
  );
}
