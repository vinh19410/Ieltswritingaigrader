import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { submitEntryTest } from "../../api-client";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Loader2, ArrowLeft } from "lucide-react";

const ENTRY_TEST_PROMPT =
  "Some people believe that technology has made our lives more complex. To what extent do you agree or disagree?";

interface StepEntryTestProps {
  onResult: (band: number) => void;
  onBack: () => void;
}

export function StepEntryTest({ onResult, onBack }: StepEntryTestProps) {
  const { t } = useTranslation('onboarding');
  const [content, setContent] = useState("");
  const [result, setResult] = useState<{ estimatedBand: number; feedback: string } | null>(null);

  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;

  const mutation = useMutation({
    mutationFn: () => submitEntryTest(content),
    onSuccess: (data) => setResult(data),
  });

  if (result) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">{t('entryTest.result.title')}</h2>
          <p className="text-muted-foreground">{result.feedback}</p>
        </div>

        <div className="flex items-center justify-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10">
            <span className="text-3xl font-bold text-primary">
              {result.estimatedBand.toFixed(1)}
            </span>
          </div>
        </div>

        <div className="flex gap-3">
          <Button className="flex-1" onClick={() => onResult(result.estimatedBand)}>
            {t('entryTest.result.useScore')}
          </Button>
          <Button variant="outline" onClick={onBack}>
            {t('entryTest.result.adjustManually')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <button
          type="button"
          className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          onClick={onBack}
        >
          <ArrowLeft className="size-4" /> {t('wizard.back')}
        </button>
        <h2 className="text-2xl font-bold">{t('entryTest.title')}</h2>
        <p className="text-muted-foreground">{t('entryTest.subtitle')}</p>
      </div>

      <div className="rounded-lg border bg-muted/50 p-4">
        <p className="text-sm font-medium">{t('entryTest.promptLabel')}</p>
        <p className="mt-1 text-sm italic">{ENTRY_TEST_PROMPT}</p>
      </div>

      <div className="space-y-2">
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t('entryTest.placeholder')}
          className="min-h-[200px] resize-none"
        />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('entryTest.wordCount', { count: wordCount })}</span>
          <span>{t('entryTest.aimFor')}</span>
        </div>
      </div>

      <Button
        className="w-full"
        onClick={() => mutation.mutate()}
        disabled={content.length < 50 || mutation.isPending}
      >
        {mutation.isPending ? (
          <>
            <Loader2 className="mr-2 size-4 animate-spin" />
            {t('entryTest.analyzing')}
          </>
        ) : (
          t('entryTest.submit')
        )}
      </Button>

      {mutation.isError && (
        <p className="text-sm text-destructive">{t('entryTest.error')}</p>
      )}
    </div>
  );
}
