import { useTranslation } from "react-i18next";
import { roundToNearestHalf } from "@writebuddy/contracts";
import type { ColumnsStep, FourBands } from "../content/lesson-types";
import { CoachBar, StepBody, StepHeading } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";
import { CriterionColumns } from "./criterion-columns";

const average = (bands: FourBands) => bands.reduce((sum, band) => sum + band, 0) / bands.length;

/** Pull one column up and feel how little the whole band moves. */
export function ColumnsStepView({ step }: { step: ColumnsStep }) {
  const { t } = useTranslation("learn");
  const { next } = useLessonRun();
  const [taskResponse, coherence, lexical, grammar] = step.bands;
  const [{ pulled, isEasierShown }, patch] = useStepState({ pulled: lexical, isEasierShown: false });
  const bands: FourBands = isEasierShown ? step.easierBands : [taskResponse, coherence, pulled, grammar];
  const overall = roundToNearestHalf(average(bands));
  const isReached = overall >= step.targetBand;
  const target = step.targetBand.toFixed(1);

  return (
    <>
      <StepBody>
        <StepHeading title={step.heading} lead={step.lead} />
        <CriterionColumns bands={bands} />
        <div className="mt-5 flex flex-wrap items-end gap-x-7 gap-y-3">
          <div>
            <p className="text-sm text-muted-foreground">{t("columns.average")}</p>
            <p className="text-2xl font-semibold tabular-nums">{average(bands)}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">{t("columns.overall")}</p>
            <p className="text-5xl leading-none font-bold tabular-nums" aria-live="polite">{overall.toFixed(1)}</p>
          </div>
          <label className="min-w-48 flex-1 text-sm">
            {t("criteria.lexicalResource")}
            <input
              type="range"
              min={lexical}
              max={9}
              step={0.5}
              value={isEasierShown ? step.easierBands[2] : pulled}
              disabled={isReached}
              onChange={(event) => patch({ pulled: Number(event.target.value) })}
              className="block h-11 w-full cursor-pointer accent-primary"
            />
          </label>
        </div>
      </StepBody>
      {isEasierShown ? (
        <CoachBar
          pose="proud"
          tone="right"
          title={t("columns.easier.title", { band: target, highest: Math.max(...step.easierBands).toFixed(1) })}
          action={{ label: t("continue"), onClick: next }}
        >
          {t("columns.easier.text", { band: pulled.toFixed(1) })}
        </CoachBar>
      ) : isReached ? (
        <CoachBar
          pose="shock"
          title={t("columns.reached.title", { band: pulled.toFixed(1) })}
          action={{ label: t("columns.showEasier"), onClick: () => patch({ isEasierShown: true }) }}
        >
          {t("columns.reached.text", { band: grammar.toFixed(1) })}
        </CoachBar>
      ) : (
        <CoachBar pose="point">{t("columns.tip")}</CoachBar>
      )}
    </>
  );
}
