import type { ComponentType, ReactNode } from "react";
import type { WritingQuestion } from "./writing-questions";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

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
      className="group h-full w-full rounded-lg text-left transition focus-visible:outline-none disabled:opacity-60"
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
