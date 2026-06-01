import { useState } from "react";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import type { DrillQuestionDoc } from "../api-client";

interface DrillExerciseMcqProps {
  question: DrillQuestionDoc;
  onSubmit: (answer: string) => void;
  disabled?: boolean;
}

export function DrillExerciseMcq({ question, onSubmit, disabled }: DrillExerciseMcqProps) {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="p-4 bg-muted rounded-lg">
        <p className="text-lg">{question.prompt}</p>
      </div>

      <RadioGroup
        value={selected ?? undefined}
        onValueChange={setSelected}
        disabled={disabled}
      >
        <div className="space-y-3">
          {(question.options ?? []).map((option, idx) => (
            <div
              key={idx}
              className="flex items-center space-x-3 p-4 border rounded-lg hover:bg-muted transition-colors"
            >
              <RadioGroupItem value={option} id={`mcq-option-${idx}`} />
              <Label htmlFor={`mcq-option-${idx}`} className="flex-1 cursor-pointer">
                {option}
              </Label>
            </div>
          ))}
        </div>
      </RadioGroup>

      <Button
        onClick={() => selected && onSubmit(selected)}
        disabled={!selected || disabled}
        className="w-full"
      >
        Check Answer
      </Button>
    </div>
  );
}
