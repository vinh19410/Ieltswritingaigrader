import { useTranslation } from "react-i18next";
import { ArrowRight, Loader2 } from "lucide-react";
import { MeoCam } from "../meo-cam";
import { Button } from "../ui/button";
import { cn } from "../ui/utils";
import { StepActions, StepHeading } from "./onboarding-step-parts";

interface StepCompletionProps {
  currentBand: number;
  targetBand: number;
  onComplete: () => void;
  onBack: () => void;
  isPending: boolean;
}

export function StepCompletion({
  currentBand,
  targetBand,
  onComplete,
  onBack,
  isPending,
}: StepCompletionProps) {
  const { t } = useTranslation("onboarding");

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <MeoCam pose="cheer" size={112} />
        <StepHeading title={t("completion.title")} description={t("completion.subtitle")} />
      </div>

      <dl className="flex items-center justify-center gap-5">
        <BandTile label={t("completion.current")} band={currentBand} />
        <ArrowRight aria-hidden="true" className="size-6 shrink-0 text-primary" />
        <BandTile label={t("completion.target")} band={targetBand} highlighted />
      </dl>

      <StepActions onBack={isPending ? undefined : onBack}>
        <Button type="button" className="flex-1" size="lg" onClick={onComplete} disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 aria-hidden="true" className="animate-spin" />
              {t("completion.saving")}
            </>
          ) : (
            t("completion.cta")
          )}
        </Button>
      </StepActions>
    </div>
  );
}

function BandTile({
  label,
  band,
  highlighted = false,
}: {
  label: string;
  band: number;
  highlighted?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-w-28 rounded-lg border px-4 py-3 text-center",
        highlighted ? "border-brand-soft-border bg-brand-soft text-brand-soft-foreground" : "bg-muted",
      )}
    >
      <dt className="text-sm leading-5.5">{label}</dt>
      <dd className="text-2xl leading-8 font-extrabold tabular-nums">{band.toFixed(1)}</dd>
    </div>
  );
}
