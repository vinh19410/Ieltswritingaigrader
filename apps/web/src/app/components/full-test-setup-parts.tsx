import type { ComponentType, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertCircle, Loader2 } from "lucide-react";
import { writingQuestionsQueryOptions } from "../server-state-query-options";
import {
  FALLBACK_TASK1_QUESTIONS,
  FALLBACK_TASK2_QUESTIONS,
  type WritingQuestion,
  type WritingTaskType,
} from "./writing-questions";
import { QuestionGrid } from "./question-selection";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

export function getFallbackQuestions(task: WritingTaskType): WritingQuestion[] {
  return task === "task1" ? FALLBACK_TASK1_QUESTIONS : FALLBACK_TASK2_QUESTIONS;
}

export function pickRandomQuestion(items: WritingQuestion[], fallback: WritingQuestion[]): WritingQuestion | null {
  const pool = items.length > 0 ? items : fallback;
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function SetupShell({ title, description, children }: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-4 rounded-lg border bg-card p-4 md:p-6">
      {(title || description) && (
        <div className="space-y-1">
          {title && <h3 className="text-xl font-semibold">{title}</h3>}
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      )}
      {children}
    </div>
  );
}

export function ModeCard({ icon: Icon, title, description, onClick, disabled, spinning }: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
  spinning?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="group h-full rounded-lg text-left transition focus-visible:outline-none disabled:opacity-60"
    >
      <Card className="h-full transition group-hover:border-primary group-hover:shadow-sm group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2">
        <CardHeader className="pb-6">
          <Icon className={`size-6 text-primary ${spinning ? "animate-spin" : ""}`} />
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
      </Card>
    </button>
  );
}

export function QuestionPicker({ task, onSelect }: {
  task: WritingTaskType;
  onSelect: (question: WritingQuestion) => void;
}) {
  const { t } = useTranslation("common");
  const questionsQuery = useQuery(writingQuestionsQueryOptions({ task, limit: 12 }));
  const fallbackQuestions = getFallbackQuestions(task);

  if (questionsQuery.isPending) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (questionsQuery.isError) {
    return (
      <div className="space-y-4">
        <Alert>
          <AlertCircle className="size-4" />
          <AlertDescription>{t("questions.error")}</AlertDescription>
        </Alert>
        <QuestionGrid questions={fallbackQuestions} onSelect={onSelect} />
      </div>
    );
  }

  return <QuestionGrid questions={questionsQuery.data.items} onSelect={onSelect} />;
}

export function SelectedQuestionPreview({ label, question }: {
  label: string;
  question: WritingQuestion;
}) {
  return (
    <Card>
      <CardHeader>
        <Badge className="w-fit">{label}</Badge>
        <CardTitle className="text-lg">{question.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="line-clamp-4 text-sm text-muted-foreground">{question.prompt}</p>
      </CardContent>
    </Card>
  );
}
