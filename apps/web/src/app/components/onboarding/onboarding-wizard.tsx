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
import { Card, CardContent } from "../ui/card";
import { AlertCircle } from "lucide-react";

type WizardStep = "choose-path" | "current-band" | "entry-test" | "target-band" | "completion";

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

  const stepIndex = { "choose-path": 0, "current-band": 0, "entry-test": 0, "target-band": 1, "completion": 2 }[step];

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
            {t('wizard.skip')}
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
            onSelectBand={handleSelectBand}
            onBack={() => setStep("choose-path")}
          />
        )}

        {step === "entry-test" && (
          <StepEntryTest
            onResult={handleEntryTestResult}
            onBack={() => setStep("choose-path")}
          />
        )}

        {step === "target-band" && (
          <StepTargetBand
            currentBand={currentBand!}
            onSelectTarget={handleSelectTarget}
            onBack={() => setStep(source === "entry-test" ? "choose-path" : "current-band")}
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

        {(completeMutation.isError || skipMutation.isError) && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>
              {completeMutation.error?.message || skipMutation.error?.message || t('wizard.error')}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
