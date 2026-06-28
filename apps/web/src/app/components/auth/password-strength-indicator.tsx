import { cn } from "../ui/utils";

type Strength = "excellent" | "strong" | "fair" | "weak" | "compromised";

const STRENGTH_CONFIG: Record<Strength, { label: string; barColor: string; textColor: string; width: string }> = {
  weak:        { label: "Weak",        barColor: "bg-red-500",    textColor: "text-red-500",    width: "w-1/4" },
  fair:        { label: "Fair",        barColor: "bg-orange-400", textColor: "text-orange-400", width: "w-2/4" },
  strong:      { label: "Strong",      barColor: "bg-yellow-500", textColor: "text-yellow-600", width: "w-3/4" },
  excellent:   { label: "Excellent",   barColor: "bg-green-500",  textColor: "text-green-600",  width: "w-full" },
  compromised: { label: "Compromised", barColor: "bg-red-600",    textColor: "text-red-600",    width: "w-full" },
};

export type { Strength };

interface Props {
  strength: Strength | null;
}

export function PasswordStrengthIndicator({ strength }: Props) {
  if (!strength) return null;
  const { label, barColor, textColor, width } = STRENGTH_CONFIG[strength];
  return (
    <div className="space-y-1 mt-1">
      <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all duration-300", barColor, width)} />
      </div>
      <p className={cn("text-xs font-medium", textColor)}>{label}</p>
    </div>
  );
}
