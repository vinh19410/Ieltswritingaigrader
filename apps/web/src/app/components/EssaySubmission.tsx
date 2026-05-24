import { useState } from "react";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Upload, FileText } from "lucide-react";

interface EssaySubmissionProps {
  onSubmit: (essay: { task: string; type: string; content: string; question: string }) => void;
}

const TASK_1_QUESTIONS = [
  "The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011.",
  "The diagram below shows the process of recycling plastic bottles.",
  "The table below shows the number of visitors to Ashdown Museum during the year before and after it was refurbished."
];

const TASK_2_QUESTIONS = [
  "Some people believe that technology has made our lives more complex. Others think it has made life easier. Discuss both views and give your opinion.",
  "Increasing numbers of students are choosing to study abroad. To what extent do the benefits outweigh the drawbacks?",
  "Some people think that governments should invest more in public services rather than in the arts. To what extent do you agree or disagree?"
];

export function EssaySubmission({ onSubmit }: EssaySubmissionProps) {
  const [taskType, setTaskType] = useState<string>("task2");
  const [essayType, setEssayType] = useState<string>("opinion");
  const [question, setQuestion] = useState<string>("");
  const [content, setContent] = useState<string>("");

  const handleSubmit = () => {
    if (!content.trim() || !question.trim()) return;
    onSubmit({ task: taskType, type: essayType, content, question });
  };

  const suggestedQuestions = taskType === "task1" ? TASK_1_QUESTIONS : TASK_2_QUESTIONS;

  return (
    <Card className="mx-auto w-full max-w-4xl overflow-hidden">
      <CardHeader className="px-4 sm:px-6">
        <CardTitle>Submit Your Essay</CardTitle>
        <CardDescription>
          Get instant feedback with band scores across all 4 IELTS criteria
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="min-w-0 space-y-2">
            <Label>Task Type</Label>
            <Select value={taskType} onValueChange={setTaskType}>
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
              <Select value={essayType} onValueChange={setEssayType}>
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
          <Textarea
            placeholder="Enter the IELTS question or prompt..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="min-h-[100px] max-w-full"
          />
          <div className="flex flex-wrap gap-2 mt-2">
            {suggestedQuestions.map((q, idx) => (
              <Button
                key={idx}
                variant="outline"
                size="sm"
                onClick={() => setQuestion(q)}
                className="text-xs"
              >
                <FileText className="w-3 h-3 mr-1" />
                Sample {idx + 1}
              </Button>
            ))}
          </div>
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
