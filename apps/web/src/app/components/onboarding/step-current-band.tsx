import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { BAND_OPTIONS, BandRadioGroup, StepActions, StepHeading } from "./onboarding-step-parts";

interface StepCurrentBandProps {
  /** The band chosen earlier, when the user comes back to this step. */
  initialBand: number | null;
  onSelectBand: (band: number) => void;
  onBack: () => void;
}

export function StepCurrentBand({ initialBand, onSelectBand, onBack }: StepCurrentBandProps) {
  const { t } = useTranslation("onboarding");
  const [band, setBand] = useState(initialBand);
  const headingId = useId();

  return (
    <div className="space-y-6">
      <StepHeading
        id={headingId}
        title={t("currentBand.title")}
        description={t("currentBand.subtitle")}
      />
      <BandRadioGroup
        bands={BAND_OPTIONS}
        value={band}
        onChange={setBand}
        labelledBy={headingId}
      />
      <StepActions onBack={onBack}>
        <Button
          type="button"
          size="lg"
          className="flex-1"
          disabled={band === null}
          onClick={() => band !== null && onSelectBand(band)}
        >
          {t("wizard.next")}
        </Button>
      </StepActions>
    </div>
  );
}
