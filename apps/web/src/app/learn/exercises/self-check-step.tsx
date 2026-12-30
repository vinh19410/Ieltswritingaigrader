import { useTranslation } from "react-i18next";
import { getLearnTaskDrafts } from "@writebuddy/contracts";
import type { ReactNode } from "react";
import type { SelfCheckStep } from "../content/lesson-types";
import { CoachBar, PaperSheet, PenNote, StepBody, StepHeading } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";
import { findSentenceMarks, type SentenceMark, type SentenceMarkKind } from "../sentence-marks";

/** What Mèo Cam suspects in a paragraph when it looks for one habit only. */
export function findSuspects(text: string, kind: SentenceMarkKind): SentenceMark[] {
  if (kind === "extend") {
    const last = [...text.matchAll(/[^.!?\n]+[.!?]*/g)].filter(([sentence]) => sentence.trim()).at(-1);
    return last ? [{ start: last.index + last[0].search(/\S/), end: last.index + last[0].length, kind }] : [];
  }
  if (kind !== "nominal") {
    return findSentenceMarks(text, { isSingleSentence: false }).filter((mark) => mark.kind === kind);
  }
  return [...text.matchAll(/(?:^|[.!?\n]\s*)((?:many|some|most)?\s*(?:people|students|they|we)\s+\w+)/gi)].map((match) => {
    const start = match.index + match[0].length - match[1]!.trimStart().length;
    return { start, end: match.index + match[0].length, kind };
  });
}

/** Five passes over the paragraph the learner handed in, each looking for a single thing. */
export function SelfCheckStepView({ step }: { step: SelfCheckStep }) {
  const { t } = useTranslation("learn");
  const { module, next } = useLessonRun();
  const [{ pass: savedPass }, patch] = useStepState({ pass: 0 });
  const passIndex = Math.min(savedPass, step.passes.length - 1);
  const pass = step.passes[passIndex]!;
  const text = getLearnTaskDrafts(module, "c1").at(-1)?.content ?? "";
  const suspects = findSuspects(text, pass.mark);
  const isLast = passIndex === step.passes.length - 1;

  const parts: ReactNode[] = [];
  let position = 0;
  for (const { start, end } of suspects) {
    parts.push(text.slice(position, start));
    parts.push(<mark key={start} className="rounded bg-danger-soft px-0.5 font-semibold text-danger-soft-foreground">{text.slice(start, end)}</mark>);
    position = end;
  }
  parts.push(text.slice(position));

  return (
    <>
      <StepBody>
        <StepHeading title={step.heading} lead={step.lead} />
        <div className="mb-4 rounded-xl border bg-card px-5 py-4" aria-live="polite">
          <h2 className="text-lg font-semibold">{pass.title}</h2>
          <p className="mt-1 text-muted-foreground">{pass.how}</p>
        </div>
        <PaperSheet>
          <p lang="en" className="font-serif text-lg leading-loose whitespace-pre-wrap">{parts}</p>
          <PenNote tone={suspects.length && pass.mark !== "extend" ? "pen" : "good"}>
            {pass.mark === "extend" ? t("selfCheck.lastSentence")
              : suspects.length ? t("selfCheck.suspects", { count: suspects.length })
                : t("selfCheck.none")}
          </PenNote>
        </PaperSheet>
        <p className="mt-4 text-center text-sm text-muted-foreground tabular-nums">
          {t("choices.position", { current: passIndex + 1, total: step.passes.length })}
        </p>
      </StepBody>
      <CoachBar
        pose="strict"
        action={{
          label: isLast ? t("continue") : t("selfCheck.nextPass"),
          onClick: () => (isLast ? next() : patch({ pass: passIndex + 1 })),
        }}
      >
        {t("selfCheck.tip")}
      </CoachBar>
    </>
  );
}
