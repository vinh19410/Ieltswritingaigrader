import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { ArrowLeft, Upload, FileText } from "lucide-react";
import {
  TASK_2_QUESTIONS,
  type WritingQuestion,
  type WritingTaskType,
} from "./writing-questions";

interface EssaySubmissionProps {
  onSubmit: (essay: { task: string; type: string; content: string; question: string }) => void;
  selectedQuestion: WritingQuestion | null;
  onChooseDifferentQuestion: () => void;
}

export function EssaySubmission({
  onSubmit,
  selectedQuestion,
  onChooseDifferentQuestion,
}: EssaySubmissionProps) {
  const [taskType, setTaskType] = useState<WritingTaskType>(selectedQuestion?.task ?? "task2");
  const [essayType, setEssayType] = useState<string>(selectedQuestion?.type ?? "opinion");
  const [question, setQuestion] = useState<string>(selectedQuestion?.prompt ?? "");
  const [content, setContent] = useState<string>("");

  useEffect(() => {
    if (!selectedQuestion) return;

    setTaskType(selectedQuestion.task);
    setEssayType(selectedQuestion.type);
    setQuestion(selectedQuestion.prompt);
    setContent("");
  }, [selectedQuestion]);

  const hasPreselectedQuestion = selectedQuestion !== null;

  const handleTaskTypeChange = (value: string) => {
    if (hasPreselectedQuestion) return;
    const nextTaskType = value as WritingTaskType;
    setTaskType(nextTaskType);
    setEssayType(nextTaskType === "task1" ? "report" : "opinion");
    setQuestion("");
  };

  const handleSubmit = () => {
    if (!content.trim() || !question.trim()) return;
    onSubmit({ task: taskType, type: essayType, content, question });
  };

  const suggestedQuestions = TASK_2_QUESTIONS;

  return (
    <Card className="mx-auto w-full max-w-4xl overflow-hidden">
      <CardHeader className="px-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <CardTitle>Submit Your Essay</CardTitle>
            <CardDescription>
              Get instant feedback with band scores across all 4 IELTS criteria
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onChooseDifferentQuestion}
            className="w-full sm:w-auto"
          >
            <ArrowLeft className="mr-2 size-4" />
            Choose question
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-6 px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="min-w-0 space-y-2">
            <Label>Task Type</Label>
            <Select value={taskType} onValueChange={handleTaskTypeChange} disabled={hasPreselectedQuestion}>
              <SelectTrigger className="min-w-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="task1">Task 1 - Report/Description</SelectItem>
                <SelectItem value="task2">Task 2 - Essay</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {taskType === "task2" && (
            <div className="min-w-0 space-y-2">
              <Label>Essay Type</Label>
              <Select value={essayType} onValueChange={setEssayType} disabled={hasPreselectedQuestion}>
                <SelectTrigger className="min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="opinion">Opinion</SelectItem>
                  <SelectItem value="discussion">Discussion</SelectItem>
                  <SelectItem value="advantages">Advantages/Disadvantages</SelectItem>
                  <SelectItem value="problem-solution">Problem-Solution</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Label>Question/Prompt</Label>
          {selectedQuestion?.imageUrl && (
            <img
              src={selectedQuestion.imageUrl}
              alt={selectedQuestion.title}
              className="w-full rounded-md border object-contain max-h-72"
            />
          )}
          <Textarea
            placeholder="Enter the IELTS question or prompt..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="min-h-[100px] max-w-full"
            readOnly={hasPreselectedQuestion}
            disabled={hasPreselectedQuestion}
          />
          {!hasPreselectedQuestion && (
          <div className="flex flex-wrap gap-2 mt-2">
            {suggestedQuestions.map((q, idx) => (
              <Button
                key={q.id}
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuestion(q.prompt);
                  setEssayType(q.type);
                }}
                className="text-xs"
              >
                <FileText className="w-3 h-3 mr-1" />
                Sample {idx + 1}
              </Button>
            ))}
          </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Your Essay</Label>
            <span className="text-xs text-muted-foreground">
              {content.split(/\s+/).filter(w => w.length > 0).length} words
            </span>
          </div>
          <Textarea
            placeholder="Paste or type your essay here..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="min-h-[300px] max-w-full font-mono"
          />
        </div>

        <Button
          onClick={handleSubmit}
          disabled={!content.trim() || !question.trim()}
          className="w-full"
          size="lg"
        >
          <Upload className="w-4 h-4 mr-2" />
          Grade My Essay
        </Button>
      </CardContent>
    </Card>
  );
}
