import { useState } from "react";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { AlertCircle } from "lucide-react";
import type { DrillQuestionDoc } from "../api-client";

interface DrillExerciseErrorCorrectionProps {
  question: DrillQuestionDoc;
  onSubmit: (answer: string) => void;
  disabled?: boolean;
}

export function DrillExerciseErrorCorrection({ question, onSubmit, disabled }: DrillExerciseErrorCorrectionProps) {
  const [answer, setAnswer] = useState("");

  return (
    <div className="space-y-4">
      <div className="p-4 bg-muted rounded-lg border-l-4 border-orange-400">
        <div className="flex items-start gap-2">
          <AlertCircle className="w-5 h-5 text-orange-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm text-muted-foreground mb-1">Find and correct the error:</p>
            <p className="text-lg">{question.prompt}</p>
          </div>
        </div>
      </div>

      <Textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        placeholder="Write the corrected sentence..."
        disabled={disabled}
        rows={3}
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
