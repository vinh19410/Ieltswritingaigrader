import { useCallback, useEffect, useState } from "react";
import { ArrowRight, FileText, ListChecks, Loader2, AlertCircle } from "lucide-react";
import { getTaskLabel, getTypeLabel, TYPE_LABEL_MAP } from "@ielts-writing-ai-grader/contracts";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { fetchWritingQuestions } from "../api-client";
import { TASK_2_QUESTIONS, type WritingQuestion, type WritingTaskType } from "./writing-questions";

interface QuestionSelectionProps {
  onSelectQuestion: (question: WritingQuestion) => void;
}

const PAGE_SIZE = 12;
const ALL_TYPES = Object.keys(TYPE_LABEL_MAP);

const FALLBACK_TASK1_QUESTIONS: WritingQuestion[] = [
  {
    id: "fallback-task1-housing",
    task: "task1",
    type: "bar chart",
    title: "Housing tenure chart",
    prompt: "The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011.",
  },
  {
    id: "fallback-task1-recycling",
    task: "task1",
    type: "process",
    title: "Plastic bottle recycling",
    prompt: "The diagram below shows the process of recycling plastic bottles.",
  },
  {
    id: "fallback-task1-museum",
    task: "task1",
    type: "table",
    title: "Museum visitor table",
    prompt: "The table below shows the number of visitors to Ashdown Museum during the year before and after it was refurbished.",
  },
];

export function QuestionSelection({ onSelectQuestion }: QuestionSelectionProps) {
  const [activeTask, setActiveTask] = useState<WritingTaskType>("task1");
  const [activeType, setActiveType] = useState<string | null>(null);
  const [questions, setQuestions] = useState<WritingQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuestions = useCallback(async (task: WritingTaskType, type: string | null, pageOffset: number) => {
    if (task === "task2") return;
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
    if (activeTask === "task1") {
      loadQuestions(activeTask, activeType, offset);
    }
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

  const displayQuestions = activeTask === "task2" ? TASK_2_QUESTIONS : questions;
  const showPagination = activeTask === "task1" && total > PAGE_SIZE;
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.ceil(total / PAGE_SIZE);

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
          <QuestionTypeFilter activeType={activeType} onFilter={handleTypeFilter} />
          {loading && <LoadingState />}
          {error && (
            <>
              <ErrorState message={error} />
              <QuestionGrid questions={FALLBACK_TASK1_QUESTIONS} onSelect={onSelectQuestion} />
            </>
          )}
          {!loading && !error && (
            <>
              <QuestionGrid questions={displayQuestions} onSelect={onSelectQuestion} />
              {showPagination && (
                <PaginationControls
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPrev={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                  onNext={() => setOffset((o) => o + PAGE_SIZE)}
                />
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="task2" className="mt-4">
          <QuestionGrid questions={TASK_2_QUESTIONS} onSelect={onSelectQuestion} />
        </TabsContent>
      </Tabs>
    </section>
  );
}

function QuestionTypeFilter({ activeType, onFilter }: { activeType: string | null; onFilter: (t: string | null) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => onFilter(null)}
        className={`rounded-full border px-3 py-1 text-sm transition ${!activeType ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary"}`}
      >
        All
      </button>
      {ALL_TYPES.map((type) => (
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

function QuestionGrid({ questions, onSelect }: { questions: WritingQuestion[]; onSelect: (q: WritingQuestion) => void }) {
  if (questions.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">No questions found.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {questions.map((question) => (
        <button
          key={question.id}
          type="button"
          onClick={() => onSelect(question)}
          className="group flex min-h-[260px] flex-col justify-between rounded-lg border bg-card p-5 text-left shadow-sm transition hover:border-primary hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <span className="space-y-3">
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
            <span className="block space-y-1">
              <span className="block text-lg font-semibold">{question.title}</span>
              <span className="block text-sm leading-6 text-muted-foreground line-clamp-3">
                {question.prompt}
              </span>
            </span>
          </span>
          <span className="mt-4 flex items-center gap-2 text-sm font-medium text-primary">
            <FileText className="size-4" />
            Select question
            <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </span>
        </button>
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
