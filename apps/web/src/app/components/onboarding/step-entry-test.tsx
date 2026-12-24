import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { submitEntryTest } from "../../api-client";
import { RadialScoreDisplay } from "../radial-score-display";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { StepActions, StepHeading } from "./onboarding-step-parts";

const ENTRY_TEST_PROMPT =
  "Some people believe that technology has made our lives more complex. To what extent do you agree or disagree?";

interface StepEntryTestProps {
  onResult: (band: number) => void;
  onBack: () => void;
}

export function StepEntryTest({ onResult, onBack }: StepEntryTestProps) {
  const { t } = useTranslation("onboarding");
  const [content, setContent] = useState("");
  const [result, setResult] = useState<{ estimatedBand: number; feedback: string } | null>(null);
  const essayId = useId();
  const hintId = useId();

  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;

  const mutation = useMutation({
    mutationFn: () => submitEntryTest(content),
    onSuccess: (data) => setResult(data),
  });

  if (result) {
    return (
      <div key="result" className="space-y-6">
        <StepHeading title={t("entryTest.result.title")} description={result.feedback} />

        <div className="flex justify-center">
          <RadialScoreDisplay
            score={result.estimatedBand}
            size={104}
            label={`${t("entryTest.result.title")}: ${result.estimatedBand.toFixed(1)}`}
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row-reverse">
          <Button
            type="button"
            size="lg"
            className="sm:flex-1"
            onClick={() => onResult(result.estimatedBand)}
          >
            {t("entryTest.result.useScore")}
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={onBack}>
            {t("entryTest.result.adjustManually")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div key="essay" className="space-y-5">
      <StepHeading title={t("entryTest.title")} description={t("entryTest.subtitle")} />

      <div className="rounded-lg border bg-muted px-4 py-3">
        <p className="text-sm font-semibold">{t("entryTest.promptLabel")}</p>
        <p lang="en" className="mt-1 text-[0.9375rem] leading-6">
          {ENTRY_TEST_PROMPT}
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor={essayId} className="block text-sm font-medium">
          {t("entryTest.label")}
        </label>
        <Textarea
          id={essayId}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t("entryTest.placeholder")}
          aria-describedby={hintId}
          className="min-h-50 resize-none"
        />
        <div
          id={hintId}
          className="flex items-center justify-between text-xs text-muted-foreground tabular-nums"
        >
          <span>{t("entryTest.wordCount", { count: wordCount })}</span>
          <span>{t("entryTest.aimFor")}</span>
        </div>
      </div>

      {mutation.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{t("entryTest.error")}</AlertDescription>
        </Alert>
      ) : null}

      <StepActions onBack={onBack}>
        <Button
          type="button"
          size="lg"
          className="flex-1"
          onClick={() => mutation.mutate()}
          disabled={content.length < 50 || mutation.isPending}
        >
          {mutation.isPending ? (
            <>
              <Loader2 aria-hidden="true" className="animate-spin" />
              {t("entryTest.analyzing")}
            </>
          ) : (
            t("entryTest.submit")
          )}
        </Button>
      </StepActions>
    </div>
  );
}
