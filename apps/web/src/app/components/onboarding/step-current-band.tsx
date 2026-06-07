import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";

const BAND_OPTIONS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

interface StepCurrentBandProps {
  onSelectBand: (band: number) => void;
  onBack: () => void;
}

export function StepCurrentBand({ onSelectBand, onBack }: StepCurrentBandProps) {
  const { t } = useTranslation('onboarding');

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {t('wizard.back')}
        </button>
        <h2 className="text-2xl font-bold">{t('currentBand.title')}</h2>
        <p className="text-muted-foreground">{t('currentBand.subtitle')}</p>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {BAND_OPTIONS.map((band) => (
          <Button
            key={band}
            variant="outline"
            className="h-12 text-lg font-medium"
            onClick={() => onSelectBand(band)}
          >
            {band.toFixed(1)}
          </Button>
        ))}
      </div>
    </div>
  );
}
