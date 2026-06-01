import { useState } from "react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import type { DrillQuestionDoc } from "../api-client";

interface DrillExerciseFillBlankProps {
  question: DrillQuestionDoc;
  onSubmit: (answer: string) => void;
  disabled?: boolean;
}

export function DrillExerciseFillBlank({ question, onSubmit, disabled }: DrillExerciseFillBlankProps) {
  const [answer, setAnswer] = useState("");

  const parts = question.prompt.split("___");

  return (
    <div className="space-y-4">
      <div className="p-4 bg-muted rounded-lg">
        <p className="text-lg">
          {parts[0]}
          <span className="inline-block min-w-[120px] border-b-2 border-primary mx-1" />
          {parts[1]}
        </p>
      </div>

      <Input
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        placeholder="Type your answer..."
        disabled={disabled}
        onKeyDown={(e) => {
          if (e.key === "Enter" && answer.trim()) onSubmit(answer.trim());
        }}
      />

      <Button
        onClick={() => onSubmit(answer.trim())}
        disabled={!answer.trim() || disabled}
        className="w-full"
      >
        Check Answer
      </Button>
    </div>
  );
}
