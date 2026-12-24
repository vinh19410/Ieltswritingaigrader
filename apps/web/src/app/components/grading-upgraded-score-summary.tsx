import { ArrowRight, ArrowUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GradingRewriteResponse } from "@writebuddy/contracts";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import { cn } from "./ui/utils";

type UpgradedBands = NonNullable<GradingRewriteResponse["upgradedBands"]>;
export type OriginalBands = Record<keyof UpgradedBands, number>;

const CRITERIA: { key: keyof UpgradedBands; code: string }[] = [
  { key: "taskResponse", code: "TR" },
  { key: "coherenceCohesion", code: "CC" },
  { key: "lexicalResource", code: "LR" },
  { key: "grammaticalRange", code: "GRA" },
];

/** Bands of the learner's essay beside the bands of its rewrite. */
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
  /** Presentational-only original (pre-rewrite) bands, sourced from the already-fetched result. */
  originalOverallBand?: number;
  originalBands?: OriginalBands;
}) {
  const { t } = useTranslation(["results", "submission"]);

  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4 @3xl:flex-row @3xl:items-center @3xl:gap-6">
      <div className="flex items-center justify-center gap-4">
        {typeof originalOverallBand === "number" && (
          <>
            <div className="flex flex-col items-center gap-1">
              <span className="text-2xl leading-8 font-bold text-muted-foreground tabular-nums">
                {originalOverallBand.toFixed(1)}
              </span>
              <span className="text-xs leading-4.5 text-muted-foreground">{t("rewrite.yourEssay")}</span>
            </div>
            <ArrowRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </>
        )}
        <div className="flex flex-col items-center gap-1 rounded-lg border border-success-soft-border bg-success-soft px-4 py-2 text-success-soft-foreground">
          <span className="text-3xl leading-9 font-bold tabular-nums">{upgradedOverallBand.toFixed(1)}</span>
          <span className="text-xs leading-4.5 font-semibold">{t("rewrite.suggestedEssay")}</span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <ul className="grid grid-cols-2 gap-2 @3xl:grid-cols-4">
          {CRITERIA.map(({ key, code }) => {
            const band = upgradedBands[key];
            const original = originalBands?.[key];
            const hasOriginal = typeof original === "number";
            const isHigher = hasOriginal && band > original;
            const labelKey = !hasOriginal || band < original ? "band" : isHigher ? "bandChange" : "bandSame";

            return (
              <li key={key} className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg bg-muted px-2 py-2.5">
                <span className="sr-only">
                  {t(`rewrite.${labelKey}`, {
                    criterion: t(`submission:grading.criteria.${key}`),
                    from: original?.toFixed(1),
                    to: band.toFixed(1),
                  })}
                </span>
                <span
                  aria-hidden="true"
                  className={cn("rounded-md px-2 py-0.5 text-xs font-bold", CRITERION_STYLES[key].badgeClass)}
                >
                  {code}
                </span>
                <span aria-hidden="true" className="flex items-center gap-1 text-sm tabular-nums">
                  {hasOriginal && (
                    <>
                      <span className="text-muted-foreground">{original.toFixed(1)}</span>
                      {isHigher ? (
                        <ArrowUp className="size-3.5 text-success-soft-foreground" />
                      ) : (
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                      )}
                    </>
                  )}
                  <span className="font-bold">{band.toFixed(1)}</span>
                </span>
              </li>
            );
          })}
        </ul>
        {wordCount ? (
          <p className="text-right text-xs leading-4.5 text-muted-foreground">
            {t("rewrite.wordCount", { count: wordCount })}
          </p>
        ) : null}
      </div>
    </div>
  );
}
