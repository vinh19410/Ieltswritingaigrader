import { Button } from "../ui/button";
import { ArrowRight, Loader2 } from "lucide-react";

interface StepCompletionProps {
  currentBand: number;
  targetBand: number;
  onComplete: () => void;
  isPending: boolean;
}

export function StepCompletion({ currentBand, targetBand, onComplete, isPending }: StepCompletionProps) {
  return (
    <div className="space-y-6 text-center">
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">You're all set!</h2>
        <p className="text-muted-foreground">
          Here's your learning path summary.
        </p>
      </div>

      <div className="flex items-center justify-center gap-4 py-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Current</p>
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <span className="text-xl font-bold">{currentBand.toFixed(1)}</span>
          </div>
        </div>

        <ArrowRight className="size-6 text-primary" />

        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">Target</p>
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <span className="text-xl font-bold text-primary">{targetBand.toFixed(1)}</span>
          </div>
        </div>
      </div>

      <Button className="w-full" size="lg" onClick={onComplete} disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="mr-2 size-4 animate-spin" />
            Saving...
          </>
        ) : (
          "Start Learning"
        )}
      </Button>
    </div>
  );
}
