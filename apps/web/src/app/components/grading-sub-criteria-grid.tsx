import { useTranslation } from "react-i18next";
import type { GradingResult } from "../app-flow-store";
import { cn } from "./ui/utils";

type SubCriteria = NonNullable<GradingResult["taskResponse"]["subCriteria"]>;

/** Readable fallback for a key the locale files do not know yet. */
function formatSubCriteriaLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

function getScoreBadgeClassName(score: number): string {
  if (score >= 8) return "border-success-soft-border bg-success-soft text-success-soft-foreground";
  if (score >= 6) return "border-warning-soft-border bg-warning-soft text-warning-soft-foreground";
  return "border-danger-soft-border bg-danger-soft text-danger-soft-foreground";
}

// IELTS band scale caps at 9; guard against historical records or model drift
// that could otherwise render values > 9.
const MAX_IELTS_BAND = 9;

function clampToBand(score: number): number {
  if (!Number.isFinite(score)) return 0;
  if (score > MAX_IELTS_BAND) return MAX_IELTS_BAND;
  if (score < 0) return 0;
  return score;
}

export function GradingSubCriteriaGrid({ subCriteria }: { subCriteria?: SubCriteria }) {
  const { t } = useTranslation("results");
  const entries = Object.entries(subCriteria ?? {});
  if (entries.length === 0) return null;

  return (
    // Its own width decides: the column can be narrow on a wide screen.
    <div className="@container">
      <dl className="grid gap-2 @md:grid-cols-2">
        {entries.map(([key, score]) => {
          const displayScore = clampToBand(score);
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2"
            >
              <dt className="min-w-0 text-[0.8125rem] leading-5 text-muted-foreground">
                {t(`subCriteria.${key}`, { defaultValue: formatSubCriteriaLabel(key) })}
              </dt>
              <dd
                className={cn(
                  "shrink-0 rounded-md border px-2 py-0.5 text-[0.8125rem] font-bold tabular-nums",
                  getScoreBadgeClassName(displayScore),
                )}
              >
                {displayScore.toFixed(1)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
