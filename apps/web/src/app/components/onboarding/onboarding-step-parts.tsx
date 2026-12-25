import { useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { cn } from "../ui/utils";

export const BAND_OPTIONS = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

/**
 * The page's `h1`. It takes the focus when a step opens: the button that led
 * here is gone, and keyboard users would otherwise start over from the top.
 */
export function StepHeading({
  id,
  title,
  description,
}: {
  id?: string;
  title: string;
  description?: ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="space-y-1.5">
      <h1
        id={id}
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl leading-8 font-bold text-balance outline-none"
      >
        {title}
      </h1>
      {description ? (
        <p className="text-[0.9375rem] leading-6 text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

/** The step's buttons: back on the left, the way forward filling the rest. */
export function StepActions({ onBack, children }: { onBack?: () => void; children?: ReactNode }) {
  const { t } = useTranslation("onboarding");

  return (
    <div className="flex gap-3">
      {onBack ? (
        <Button type="button" variant="outline" size="lg" className="px-4" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          {t("wizard.back")}
        </Button>
      ) : null}
      {children}
    </div>
  );
}

/** One choice of a radio group, drawn as a card that can be pressed anywhere. */
export function RadioCard({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();

  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:border-border-strong",
        "has-data-[state=checked]:border-primary has-data-[state=checked]:bg-brand-soft",
        className,
      )}
    >
      <RadioGroupItem id={id} value={value} />
      {children}
    </label>
  );
}

/** Bands as radio cards. `null` means nothing is chosen yet. */
export function BandRadioGroup({
  bands,
  value,
  onChange,
  labelledBy,
}: {
  bands: number[];
  value: number | null;
  onChange: (band: number) => void;
  labelledBy: string;
}) {
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      value={value === null ? "" : String(value)}
      onValueChange={(next) => onChange(Number(next))}
      className="grid-cols-3 gap-2 sm:grid-cols-4"
    >
      {bands.map((band) => (
        <RadioCard key={band} value={String(band)}>
          <span className="text-base font-semibold tabular-nums">{band.toFixed(1)}</span>
        </RadioCard>
      ))}
    </RadioGroup>
  );
}
