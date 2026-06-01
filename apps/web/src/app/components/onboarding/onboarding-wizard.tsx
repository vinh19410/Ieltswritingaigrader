import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { completeOnboarding, skipOnboarding } from "../../api-client";
import { StepCurrentBand } from "./step-current-band";
import { StepEntryTest } from "./step-entry-test";
import { StepTargetBand } from "./step-target-band";
import { StepCompletion } from "./step-completion";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";

type WizardStep = "current-band" | "entry-test" | "target-band" | "completion";

export function OnboardingWizard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<WizardStep>("current-band");
  const [currentBand, setCurrentBand] = useState<number | null>(null);
  const [targetBand, setTargetBand] = useState<number | null>(null);
  const [source, setSource] = useState<"manual" | "entry-test">("manual");

  const skipMutation = useMutation({
    mutationFn: skipOnboarding,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
      void navigate({ to: "/questions" });
    },
  });

  const completeMutation = useMutation({
    mutationFn: completeOnboarding,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
      void queryClient.invalidateQueries({ queryKey: ["user-settings"] });
      void navigate({ to: "/questions" });
    },
  });

  const handleSkip = () => skipMutation.mutate();

  const handleSelectBand = (band: number) => {
    setCurrentBand(band);
    setSource("manual");
    setStep("target-band");
  };

  const handleEntryTestResult = (band: number) => {
    setCurrentBand(band);
    setSource("entry-test");
    setStep("target-band");
  };

  const handleSelectTarget = (band: number) => {
    setTargetBand(band);
    setStep("completion");
  };

  const handleComplete = () => {
    if (currentBand === null || targetBand === null) return;
    completeMutation.mutate({ currentBand, targetBand, source });
  };

  const stepIndex = { "current-band": 0, "entry-test": 0, "target-band": 1, "completion": 2 }[step];

  return (
    <Card className="border-0 shadow-lg">
      <CardContent className="p-6 md:p-8">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-2 w-12 rounded-full transition-colors ${
                  i <= stepIndex ? "bg-primary" : "bg-muted"
                }`}
              />
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSkip}
            disabled={skipMutation.isPending}
          >
            Skip
          </Button>
        </div>

        {step === "current-band" && (
          <StepCurrentBand
            onSelectBand={handleSelectBand}
            onStartEntryTest={() => setStep("entry-test")}
          />
        )}

        {step === "entry-test" && (
          <StepEntryTest
            onResult={handleEntryTestResult}
            onBack={() => setStep("current-band")}
          />
        )}

        {step === "target-band" && (
          <StepTargetBand
            currentBand={currentBand!}
            onSelectTarget={handleSelectTarget}
            onBack={() => setStep("current-band")}
          />
        )}

        {step === "completion" && (
          <StepCompletion
            currentBand={currentBand!}
            targetBand={targetBand!}
            onComplete={handleComplete}
            isPending={completeMutation.isPending}
          />
        )}
      </CardContent>
    </Card>
  );
}
