import { useState } from "react";
import { ArrowRight, FileText, ListChecks } from "lucide-react";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import {
  TASK_1_QUESTIONS,
  TASK_2_QUESTIONS,
  type WritingQuestion,
  type WritingTaskType,
} from "./writing-questions";

interface QuestionSelectionProps {
  onSelectQuestion: (question: WritingQuestion) => void;
}

const questionGroups: Record<WritingTaskType, WritingQuestion[]> = {
  task1: TASK_1_QUESTIONS,
  task2: TASK_2_QUESTIONS,
};

export function QuestionSelection({ onSelectQuestion }: QuestionSelectionProps) {
  const [activeTask, setActiveTask] = useState<WritingTaskType>("task2");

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

      <Tabs value={activeTask} onValueChange={(value) => setActiveTask(value as WritingTaskType)}>
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="task2">Task 2</TabsTrigger>
          <TabsTrigger value="task1">Task 1</TabsTrigger>
        </TabsList>

        {(["task2", "task1"] as WritingTaskType[]).map((task) => (
          <TabsContent key={task} value={task} className="mt-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {questionGroups[task].map((question) => (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => onSelectQuestion(question)}
                  className="group flex min-h-[260px] flex-col justify-between rounded-lg border bg-card p-5 text-left shadow-sm transition hover:border-primary hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <span className="space-y-4">
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge>{question.taskLabel}</Badge>
                      <Badge variant="outline">{question.typeLabel}</Badge>
                    </span>
                    <span className="block space-y-2">
                      <span className="block text-lg font-semibold">{question.title}</span>
                      <span className="block text-sm leading-6 text-muted-foreground">
                        {question.prompt}
                      </span>
                    </span>
                  </span>
                  <span className="mt-5 flex items-center gap-2 text-sm font-medium text-primary">
                    <FileText className="size-4" />
                    Select question
                    <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                  </span>
                </button>
              ))}
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
