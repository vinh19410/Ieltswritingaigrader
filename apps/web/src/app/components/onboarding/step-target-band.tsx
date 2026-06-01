import { Button } from "../ui/button";
import { ArrowLeft } from "lucide-react";

const BAND_OPTIONS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

interface StepTargetBandProps {
  currentBand: number;
  onSelectTarget: (band: number) => void;
  onBack: () => void;
}

export function StepTargetBand({ currentBand, onSelectTarget, onBack }: StepTargetBandProps) {
  const availableBands = BAND_OPTIONS.filter((b) => b > currentBand);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <button
          type="button"
          className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          onClick={onBack}
        >
          <ArrowLeft className="size-4" /> Back
        </button>
        <h2 className="text-2xl font-bold">What's your target band?</h2>
        <p className="text-muted-foreground">
          Your current band is <span className="font-semibold">{currentBand.toFixed(1)}</span>.
          Select the band you're aiming for.
        </p>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {availableBands.map((band) => (
          <Button
            key={band}
            variant="outline"
            className="h-12 text-lg font-medium"
            onClick={() => onSelectTarget(band)}
          >
            {band.toFixed(1)}
          </Button>
        ))}
      </div>
    </div>
  );
}
