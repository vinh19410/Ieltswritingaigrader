import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { completeOnboarding, skipOnboarding } from "../../api-client";
import { onboardingStatusQueryOptions } from "../../server-state-query-options";
import { StepChoosePath } from "./step-choose-path";
import { StepCurrentBand } from "./step-current-band";
import { StepEntryTest } from "./step-entry-test";
import { StepTargetBand } from "./step-target-band";
import { StepCompletion } from "./step-completion";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Alert, AlertDescription } from "../ui/alert";
import { cn } from "../ui/utils";
import { AlertCircle } from "lucide-react";

type WizardStep = "choose-path" | "current-band" | "entry-test" | "target-band" | "completion";

const TOTAL_STEPS = 3;
/** The entry test and choosing a band yourself are two ways through the first step. */
const STEP_NUMBERS: Record<WizardStep, number> = {
  "choose-path": 1,
  "current-band": 1,
  "entry-test": 1,
  "target-band": 2,
  completion: 3,
};

export function OnboardingWizard() {
  const queryClient = useQueryClient();
  const { t } = useTranslation('onboarding');
  const [step, setStep] = useState<WizardStep>("choose-path");
  const [currentBand, setCurrentBand] = useState<number | null>(null);
  const [targetBand, setTargetBand] = useState<number | null>(null);
  const [source, setSource] = useState<"manual" | "entry-test">("manual");

  /** The onboarding layout then opens the page the user came for. */
  const markDone = () => {
    // Do not wait for the refetch: with the old status, that page would send the user back here.
    queryClient.setQueryData(onboardingStatusQueryOptions().queryKey, (status) =>
      status && { ...status, completed: true });
    void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
  };

  const skipMutation = useMutation({
    mutationFn: skipOnboarding,
    onSuccess: () => {
      markDone();
    },
  });

  const completeMutation = useMutation({
    mutationFn: completeOnboarding,
    onSuccess: () => {
      markDone();
      void queryClient.invalidateQueries({ queryKey: ["user-settings"] });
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

  const stepNumber = STEP_NUMBERS[step];
  const saveError = completeMutation.error ?? skipMutation.error;

  return (
    <Card className="p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <p className="text-sm font-semibold tabular-nums">
            {t("wizard.step", { current: stepNumber, total: TOTAL_STEPS })}
          </p>
          <div aria-hidden="true" className="flex gap-1.5">
            {Array.from({ length: TOTAL_STEPS }, (_, index) => (
              <span
                key={index}
                className={cn(
                  "h-1.5 w-8 rounded-full transition-colors sm:w-12",
                  index < stepNumber ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleSkip}
          disabled={skipMutation.isPending}
        >
          {t("wizard.skip")}
        </Button>
      </div>

      {step === "choose-path" && (
        <StepChoosePath
          onChooseEntryTest={() => setStep("entry-test")}
          onChooseSelfSelect={() => setStep("current-band")}
        />
      )}

      {step === "current-band" && (
        <StepCurrentBand
          initialBand={source === "manual" ? currentBand : null}
          onSelectBand={handleSelectBand}
          onBack={() => setStep("choose-path")}
        />
      )}

      {step === "entry-test" && (
        <StepEntryTest onResult={handleEntryTestResult} onBack={() => setStep("choose-path")} />
      )}

      {step === "target-band" && currentBand !== null && (
        <StepTargetBand
          currentBand={currentBand}
          initialTarget={targetBand}
          onSelectTarget={handleSelectTarget}
          onBack={() => setStep(source === "entry-test" ? "choose-path" : "current-band")}
        />
      )}

      {step === "completion" && currentBand !== null && targetBand !== null && (
        <StepCompletion
          currentBand={currentBand}
          targetBand={targetBand}
          onComplete={handleComplete}
          onBack={() => setStep("target-band")}
          isPending={completeMutation.isPending}
        />
      )}

      {saveError ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{saveError.message || t("wizard.error")}</AlertDescription>
        </Alert>
      ) : null}
    </Card>
  );
}
