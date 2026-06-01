import { Button } from "../ui/button";

const BAND_OPTIONS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

interface StepCurrentBandProps {
  onSelectBand: (band: number) => void;
  onStartEntryTest: () => void;
}

export function StepCurrentBand({ onSelectBand, onStartEntryTest }: StepCurrentBandProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">What's your current band?</h2>
        <p className="text-muted-foreground">
          Select your current IELTS Writing band score, or take a quick test to find out.
        </p>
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

      <div className="pt-2 text-center">
        <button
          type="button"
          className="text-sm text-primary underline-offset-4 hover:underline"
          onClick={onStartEntryTest}
        >
          I don't know my level — take a quick test
        </button>
      </div>
    </div>
  );
}
