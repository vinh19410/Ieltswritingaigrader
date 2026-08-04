import { ArrowRight, ArrowUp } from "lucide-react";
import type { GradingRewriteResponse } from "@writebuddy/contracts";
import { getBandColorClass } from "./grading-band-color";
import { cn } from "./ui/utils";

type UpgradedBands = NonNullable<GradingRewriteResponse["upgradedBands"]>;
export type OriginalBands = Record<keyof UpgradedBands, number>;

const REWRITE_CRITERION_LABELS: Record<keyof UpgradedBands, string> = {
  taskResponse: "Task Response",
  coherenceCohesion: "Coherence & Cohesion",
  lexicalResource: "Lexical Resource",
  grammaticalRange: "Grammatical Range",
};

/**
 * Text/border variants for each literal `getBandColorClass` output. Kept as a lookup table
 * (not string-replace) so every class name is a literal in this file's source — required for
 * Tailwind's JIT scanner to generate the CSS, and avoids duplicating the band→color thresholds
 * that already live in `grading-band-color.ts`.
 */
const BAND_COLOR_VARIANTS: Record<string, { text: string; border: string }> = {
  "bg-green-500": { text: "text-green-500", border: "border-green-500" },
  "bg-blue-500": { text: "text-blue-500", border: "border-blue-500" },
  "bg-yellow-500": { text: "text-yellow-500", border: "border-yellow-500" },
  "bg-orange-500": { text: "text-orange-500", border: "border-orange-500" },
  "bg-red-500": { text: "text-red-500", border: "border-red-500" },
};

function getBandColorVariant(band: number) {
  return BAND_COLOR_VARIANTS[getBandColorClass(band)] ?? BAND_COLOR_VARIANTS["bg-red-500"];
}

export function GradingUpgradedScoreSummary({
  upgradedBands,
  upgradedOverallBand,
  wordCount,
  originalOverallBand,
  originalBands,
}: {
  upgradedBands: UpgradedBands;
  upgradedOverallBand: number;
  wordCount?: number;
  /** Presentational-only original (pre-rewrite) bands, sourced from the already-fetched result (RT2). */
  originalOverallBand?: number;
  originalBands?: OriginalBands;
}) {
  const entries = Object.entries(upgradedBands) as [keyof UpgradedBands, number][];
  const overallVariant = getBandColorVariant(upgradedOverallBand);
  const hasOriginal = typeof originalOverallBand === "number";

  return (
    <div className="space-y-6 rounded-xl border bg-muted/10 p-4 sm:p-6">
      <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-8">
        {hasOriginal && (
          <>
            <div className="flex flex-col items-center gap-1.5 opacity-60">
              <span className="text-xs font-medium text-muted-foreground">Bài của bạn</span>
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-muted-foreground/30 bg-background">
                <span className="text-xl font-bold tabular-nums">{originalOverallBand!.toFixed(1)}</span>
              </div>
            </div>
            <ArrowRight className="h-6 w-6 shrink-0 rotate-90 text-muted-foreground sm:rotate-0" aria-hidden="true" />
          </>
        )}
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-xs font-bold text-foreground">Bài viết gợi ý</span>
          <div className={cn("flex h-20 w-20 items-center justify-center rounded-full border-4 bg-background", overallVariant.border)}>
            <span className={cn("text-2xl font-bold tabular-nums", overallVariant.text)}>
              {upgradedOverallBand.toFixed(1)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {entries.map(([key, band]) => {
          const original = originalBands?.[key];
          const variant = getBandColorVariant(band);

          return (
            <div key={key} className="space-y-1 rounded-lg border bg-background px-3 py-2.5 text-center">
              <span className="block truncate text-xs font-medium text-muted-foreground">
                {REWRITE_CRITERION_LABELS[key]}
              </span>
              <div className="flex items-center justify-center gap-1.5">
                {typeof original === "number" && (
                  <>
                    <span className="text-sm text-muted-foreground line-through opacity-60">
                      {original.toFixed(1)}
                    </span>
                    {band > original ? (
                      <ArrowUp className={cn("h-3.5 w-3.5", variant.text)} aria-hidden="true" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    )}
                  </>
                )}
                <span className={cn("text-sm font-bold tabular-nums", variant.text)}>{band.toFixed(1)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {wordCount && <p className="text-right text-xs text-muted-foreground">{wordCount} words</p>}
    </div>
  );
}
