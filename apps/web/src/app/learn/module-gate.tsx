import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  LEARN_GATE_GRAMMAR_BAND,
  LEARN_GATE_SCORE_PERCENT,
  LEARN_TASK_IDS,
  type LearnGate,
} from "@writebuddy/contracts";
import { Progress } from "../components/ui/progress";

/** The four conditions at the end of the module, and what to do about the ones still open. */
export function ModuleGate({ gate, hasFinishedSteps }: { gate: LearnGate; hasFinishedSteps: boolean }) {
  const { t } = useTranslation("learn");
  const { score, submitted, revised, grammar } = gate;
  const tasks = LEARN_TASK_IDS.length;
  const conditions = [
    { key: "score", isMet: score.isMet, value: `${score.percent}% / ${LEARN_GATE_SCORE_PERCENT}%`, share: score.percent / LEARN_GATE_SCORE_PERCENT },
    { key: "submitted", isMet: submitted.isMet, value: `${submitted.count} / ${tasks}`, share: submitted.count / tasks },
    { key: "revised", isMet: revised.isMet, value: `${revised.count} / ${tasks}`, share: revised.count / tasks },
    {
      key: "grammar",
      isMet: grammar.isMet,
      value: `${grammar.band?.toFixed(1) ?? "–"} / ${LEARN_GATE_GRAMMAR_BAND.toFixed(1)}`,
      share: (grammar.band ?? 0) / LEARN_GATE_GRAMMAR_BAND,
    },
  ];

  return (
    <section aria-labelledby="learn-gate" className="rounded-xl border bg-card p-5">
      <h2 id="learn-gate" className="text-lg font-semibold">{t("gate.title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t(gate.isOpen ? "gate.open" : "gate.lead")}</p>
      <ul className="mt-4 space-y-4">
        {conditions.map(({ key, isMet, value, share }) => (
          <li key={key}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-1.5">
                {t(`gate.${key}`)}
                {isMet ? <Check className="size-4 text-success-soft-foreground" aria-label={t("gate.met")} /> : null}
              </span>
              <b className="tabular-nums">{value}</b>
            </div>
            <Progress value={Math.min(100, share * 100)} aria-label={t(`gate.${key}`)} />
            {hasFinishedSteps && !isMet && (key === "score" || key === "grammar") ? (
              <p className="mt-1.5 text-sm text-muted-foreground">{t(`gate.${key}Help`)}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
