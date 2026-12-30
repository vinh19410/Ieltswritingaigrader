import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { FormulaStep, QuotedNote } from "../content/lesson-types";
import { CoachBar, PAPER_SENTENCE, PaperSheet, PenNote, QuotedText, StepBody, StepHeading } from "../lesson-parts";
import { useLessonRun } from "../lesson-run";

/** From a model sentence to the pattern behind it. */
export function FormulaStepView({ step }: { step: FormulaStep }) {
  const { t } = useTranslation("learn");
  const { next } = useLessonRun();
  const [note, setNote] = useState<QuotedNote | null>(null);

  return (
    <>
      <StepBody>
        <StepHeading title={step.heading} lead={step.lead} />
        <PaperSheet>
          {step.before ? (
            <p lang="en" className="mb-3 font-serif text-lg text-muted-foreground line-through decoration-pen">{step.before}</p>
          ) : null}
          <p className={PAPER_SENTENCE}>
            <QuotedText text={step.model} notes={step.parts} active={note} onSelect={setNote} tone="good" />
          </p>
          <div aria-live="polite"><PenNote tone="good">{note?.note ?? t("formula.tapParts")}</PenNote></div>
        </PaperSheet>
        <div className="mt-6 rounded-xl border border-brand-soft-border bg-brand-soft px-5 py-4 text-brand-soft-foreground">
          <h2 className="text-sm font-semibold">{t("formula.title")}</h2>
          <p className="mt-1 text-lg font-semibold">{step.formula}</p>
        </div>
      </StepBody>
      <CoachBar pose="point" action={{ label: t("continue"), onClick: next }}>{t("formula.tip")}</CoachBar>
    </>
  );
}
