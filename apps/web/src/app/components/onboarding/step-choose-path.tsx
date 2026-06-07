import { ClipboardCheck, Target } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";

interface StepChoosePathProps {
  onChooseEntryTest: () => void;
  onChooseSelfSelect: () => void;
}

export function StepChoosePath({ onChooseEntryTest, onChooseSelfSelect }: StepChoosePathProps) {
  const { t } = useTranslation('onboarding');

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h2 className="text-2xl font-bold">{t('choosePath.title')}</h2>
        <p className="text-muted-foreground">{t('choosePath.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={onChooseEntryTest}
          aria-label={`${t('choosePath.entryTest.title')} — ${t('choosePath.entryTest.badge')}`}
          className="relative flex cursor-pointer flex-col items-center gap-4 rounded-xl border-2 border-primary p-6 text-center transition-shadow hover:shadow-md"
        >
          <span className="absolute -top-3 left-4 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
            {t('choosePath.entryTest.badge')}
          </span>
          <ClipboardCheck className="h-10 w-10 text-primary" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">{t('choosePath.entryTest.title')}</h3>
            <p className="text-sm text-muted-foreground">{t('choosePath.entryTest.desc')}</p>
          </div>
          <Button size="lg" className="w-full" tabIndex={-1} asChild>
            <span>{t('choosePath.entryTest.cta')}</span>
          </Button>
        </button>

        <button
          type="button"
          onClick={onChooseSelfSelect}
          aria-label={`${t('choosePath.selfSelect.title')} — ${t('choosePath.selfSelect.desc')}`}
          className="flex cursor-pointer flex-col items-center gap-4 rounded-xl border border-muted p-6 text-center transition-shadow hover:shadow-md"
        >
          <Target className="h-8 w-8 text-muted-foreground" />
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">{t('choosePath.selfSelect.title')}</h3>
            <p className="text-sm text-muted-foreground">{t('choosePath.selfSelect.desc')}</p>
          </div>
          <Button variant="outline" className="w-full" tabIndex={-1} asChild>
            <span>{t('choosePath.selfSelect.cta')}</span>
          </Button>
        </button>
      </div>
    </div>
  );
}
