import type { GradingRewriteResponse } from "@writebuddy/contracts";
import { cn } from "./ui/utils";

type UpgradedBands = NonNullable<GradingRewriteResponse["upgradedBands"]>;

const REWRITE_CRITERION_COLORS: Record<keyof UpgradedBands, string> = {
  taskResponse: "border-l-blue-400",
  coherenceCohesion: "border-l-purple-400",
  lexicalResource: "border-l-amber-400",
  grammaticalRange: "border-l-red-400",
};

const REWRITE_CRITERION_LABELS: Record<keyof UpgradedBands, string> = {
  taskResponse: "Task Response",
  coherenceCohesion: "Coherence & Cohesion",
  lexicalResource: "Lexical Resource",
  grammaticalRange: "Grammatical Range",
};

export function GradingUpgradedScoreSummary({
  upgradedBands,
  upgradedOverallBand,
  wordCount,
}: {
  upgradedBands: UpgradedBands;
  upgradedOverallBand: number;
  wordCount?: number;
}) {
  const entries = Object.entries(upgradedBands) as [keyof UpgradedBands, number][];

  return (
    <div className="rounded-md border bg-muted/20 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background px-3 py-2">
        <span className="text-sm font-medium text-muted-foreground">Overall sau cải thiện</span>
        <span className="text-2xl font-bold tabular-nums">{upgradedOverallBand.toFixed(1)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {entries.map(([key, band]) => (
          <div
            key={key}
            className={cn(
              "flex items-center justify-between gap-2 rounded-md bg-background px-3 py-2 border-l-4",
              REWRITE_CRITERION_COLORS[key],
            )}
          >
            <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
              {REWRITE_CRITERION_LABELS[key]}
            </span>
            <span className="shrink-0 text-sm font-bold tabular-nums">
              {band.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
      {wordCount && (
        <p className="text-xs text-muted-foreground text-right">
          {wordCount} words
        </p>
      )}
    </div>
  );
}
