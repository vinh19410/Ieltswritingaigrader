import type { GradingResult } from "../app-flow-store";
import { cn } from "./ui/utils";

type SubCriteria = NonNullable<GradingResult["taskResponse"]["subCriteria"]>;

function formatSubCriteriaLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

function getScoreClassName(score: number): string {
  if (score >= 8) return "border-green-200 bg-green-50 text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300";
  if (score >= 6) return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300";
  return "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300";
}

export function GradingSubCriteriaGrid({ subCriteria }: { subCriteria?: SubCriteria }) {
  const entries = Object.entries(subCriteria ?? {});
  if (entries.length === 0) return null;

  return (
    <div className="grid gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-2">
      {entries.map(([key, score]) => (
        <div key={key} className="flex items-center justify-between gap-3 rounded-md bg-background px-3 py-2">
          <span className="min-w-0 text-sm font-medium text-muted-foreground">
            {formatSubCriteriaLabel(key)}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-md border px-2 py-0.5 text-sm font-bold tabular-nums",
              getScoreClassName(score)
            )}
          >
            {score.toFixed(1)}
          </span>
        </div>
      ))}
    </div>
  );
}
