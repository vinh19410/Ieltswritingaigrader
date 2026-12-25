import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { BAND_OPTIONS, BandRadioGroup, StepActions, StepHeading } from "./onboarding-step-parts";

interface StepTargetBandProps {
  currentBand: number;
  /** The target chosen earlier, when the user comes back to this step. */
  initialTarget: number | null;
  onSelectTarget: (band: number) => void;
  onBack: () => void;
}

export function StepTargetBand({
  currentBand,
  initialTarget,
  onSelectTarget,
  onBack,
}: StepTargetBandProps) {
  const { t } = useTranslation("onboarding");
  const availableBands = BAND_OPTIONS.filter((band) => band > currentBand);
  // A target kept from before may no longer be above the current band.
  const [target, setTarget] = useState(
    initialTarget !== null && initialTarget > currentBand ? initialTarget : null,
  );
  const headingId = useId();

  return (
    <div className="space-y-6">
      <StepHeading
        id={headingId}
        title={t("targetBand.title")}
        description={
          availableBands.length > 0
            ? t("targetBand.subtitle", { band: currentBand.toFixed(1) })
            : t("targetBand.none")
        }
      />
      {availableBands.length > 0 ? (
        <BandRadioGroup
          bands={availableBands}
          value={target}
          onChange={setTarget}
          labelledBy={headingId}
        />
      ) : null}
      <StepActions onBack={onBack}>
        {availableBands.length > 0 ? (
          <Button
            type="button"
            size="lg"
            className="flex-1"
            disabled={target === null}
            onClick={() => target !== null && onSelectTarget(target)}
          >
            {t("wizard.next")}
          </Button>
        ) : null}
      </StepActions>
    </div>
  );
}
