import { useCallback, useEffect, useState } from "react";
import { ArrowRight, FileText, ListChecks, Loader2, AlertCircle } from "lucide-react";
import { getTaskLabel, getTypeLabel } from "@ielts-writing-ai-grader/contracts";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { fetchWritingQuestions } from "../api-client";
import { FALLBACK_TASK1_QUESTIONS, FALLBACK_TASK2_QUESTIONS, type WritingQuestion, type WritingTaskType } from "./writing-questions";

interface QuestionSelectionProps {
  onSelectQuestion: (question: WritingQuestion) => void;
}

const PAGE_SIZE = 12;
const TASK1_TYPES = ['bar chart', 'line graph', 'pie chart', 'table', 'map', 'process', 'mixed'];
const TASK2_TYPES = ['agree or disagree', 'discussion', 'causes, problems and solutions', 'advantages and disadvantages', 'two-part question', 'positive or negative development'];

export function QuestionSelection({ onSelectQuestion }: QuestionSelectionProps) {
  const [activeTask, setActiveTask] = useState<WritingTaskType>("task1");
  const [activeType, setActiveType] = useState<string | null>(null);
  const [questions, setQuestions] = useState<WritingQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuestions = useCallback(async (task: WritingTaskType, type: string | null, pageOffset: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchWritingQuestions({
        task,
        type: type ?? undefined,
        limit: PAGE_SIZE,
        offset: pageOffset,
      });
      setQuestions(data.items as WritingQuestion[]);
      setTotal(data.total);
    } catch {
      setError("Could not load questions. Please check that the API is running.");
      setQuestions([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuestions(activeTask, activeType, offset);
  }, [activeTask, activeType, offset, loadQuestions]);

  function handleTaskChange(task: string) {
    setActiveTask(task as WritingTaskType);
    setActiveType(null);
    setOffset(0);
  }

  function handleTypeFilter(type: string | null) {
    setActiveType(type);
    setOffset(0);
  }

  const displayQuestions = questions;
  const showPagination = total > PAGE_SIZE;
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const activeTypes = activeTask === "task1" ? TASK1_TYPES : TASK2_TYPES;
  const fallbackQuestions = activeTask === "task1" ? FALLBACK_TASK1_QUESTIONS : FALLBACK_TASK2_QUESTIONS;

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
          <ListChecks className="size-4 text-primary" />
          IELTS writing questions
        </div>
        <div className="max-w-3xl space-y-2">
          <h2 className="text-2xl font-bold md:text-3xl">Choose a question first</h2>
          <p className="text-muted-foreground">
            Pick a Task 1 or Task 2 prompt, then write and submit your essay on the next screen.
          </p>
        </div>
      </div>

      <Tabs value={activeTask} onValueChange={handleTaskChange}>
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="task1">Task 1</TabsTrigger>
          <TabsTrigger value="task2">Task 2</TabsTrigger>
        </TabsList>

        <TabsContent value="task1" className="mt-4 space-y-4">
          <QuestionTabContent
            types={activeTypes}
            activeType={activeType}
            onFilter={handleTypeFilter}
            loading={loading}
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
            loading={loading}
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
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => onFilter(null)}
        className={`rounded-full border px-3 py-1 text-sm transition ${!activeType ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
      >
        All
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
        Select question
        <ArrowRight className="size-4 transition group-hover:translate-x-1" />
      </span>
    </button>
  );
}

function QuestionGrid({ questions, onSelect }: { questions: WritingQuestion[]; onSelect: (q: WritingQuestion) => void }) {
  if (questions.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">No questions found.</p>;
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
  return (
    <div className="flex items-center justify-center gap-4 pt-2">
      <button type="button" onClick={onPrev} disabled={currentPage <= 1} className="rounded-md border px-4 py-2 text-sm disabled:opacity-40">
        Previous
      </button>
      <span className="text-sm text-muted-foreground">Page {currentPage} of {totalPages}</span>
      <button type="button" onClick={onNext} disabled={currentPage >= totalPages} className="rounded-md border px-4 py-2 text-sm disabled:opacity-40">
        Next
      </button>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="size-6 animate-spin text-primary" />
      <span className="ml-2 text-muted-foreground">Loading questions...</span>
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
