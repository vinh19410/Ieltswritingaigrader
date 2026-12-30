import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  LEARN_ISSUE_LESSONS,
  getNextLearnStep,
  isLearnStepDone,
  isLearnStepUnlocked,
  type LearnBands,
  type LearnDraft,
  type LearnModuleState,
  type LearnTaskId,
} from "@writebuddy/contracts";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import type { QuotedNote } from "./content/lesson-types";
import { PaperSheet, PenNote, QuotedText, StepHeading } from "./lesson-parts";
import { StepLink } from "./step-link";

const CRITERIA: { key: keyof LearnBands; color: string }[] = [
  { key: "taskResponse", color: "bg-criterion-tr-solid" },
  { key: "coherenceCohesion", color: "bg-criterion-cc-solid" },
  { key: "lexicalResource", color: "bg-criterion-lr-solid" },
  { key: "grammaticalRange", color: "bg-criterion-gra-solid" },
];

/** The latest draft as graded, against the ones before it. */
export function DraftReport({ taskId, drafts, module, onRewrite }: {
  taskId: LearnTaskId;
  drafts: readonly LearnDraft[];
  module: LearnModuleState;
  onRewrite: () => void;
}) {
  const { t } = useTranslation("learn");
  const [note, setNote] = useState<QuotedNote | null>(null);
  const latest = drafts.at(-1)!;
  const previous = drafts.at(-2);
  const rise = previous ? latest.overallBand - previous.overallBand : 0;
  const isDone = isLearnStepDone(taskId, module);
  const nextStep = isDone ? getNextLearnStep(module) : null;
  const removed = previous ? previous.issues.length - latest.issues.length : 0;
  const notes = latest.issues.map(({ quote, problem, hint }) => ({ quote, note: `${problem} ${hint}` }));

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section>
        <StepHeading
          title={
            !previous ? t("report.first", { band: latest.overallBand.toFixed(1) })
              : rise > 0 ? t("report.up", { rise: rise.toFixed(1), band: latest.overallBand.toFixed(1) })
                : t("report.same", { no: latest.draftNo, band: latest.overallBand.toFixed(1) })
          }
          lead={isDone ? t("report.done") : t("report.rewriteToClose")}
        />
        {previous ? <DraftSteps drafts={drafts} /> : null}
        <dl className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {CRITERIA.map(({ key, color }) => {
            const band = latest.bands[key];
            const before = previous?.bands[key];
            return (
              <div key={key}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <dt>{t(`criteria.${key}`)}</dt>
                  <dd className="font-bold tabular-nums">
                    {before !== undefined && before !== band ? (
                      <span className="font-normal text-muted-foreground">{before.toFixed(1)} → </span>
                    ) : null}
                    {band.toFixed(1)}
                  </dd>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full ${color}`} style={{ width: `${(band / 9) * 100}%` }} />
                </div>
              </div>
            );
          })}
        </dl>
        <PaperSheet className="mt-7">
          <p className="font-serif text-lg leading-loose whitespace-pre-wrap">
            <QuotedText text={latest.content} notes={notes} active={note} onSelect={setNote} />
          </p>
          <div aria-live="polite">{note ? <PenNote>{note.note}</PenNote> : <PenNote tone="good">{latest.praise}</PenNote>}</div>
        </PaperSheet>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="button" size="lg" variant={isDone ? "outline" : "default"} onClick={onRewrite}>
            {t(latest.issues.length ? "report.rewrite" : "report.tryAgain", { no: latest.draftNo + 1 })}
          </Button>
          {nextStep && isLearnStepUnlocked(nextStep, module) ? (
            <Button asChild size="lg">
              <StepLink stepId={nextStep}>{t("home.enter", { step: t(`steps.${nextStep.replace(".", "-")}`) })}</StepLink>
            </Button>
          ) : isDone ? (
            <Button asChild size="lg"><Link to="/learn">{t("backToModule")}</Link></Button>
          ) : null}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{t("report.estimate")}</p>
      </section>
      <aside className="lg:sticky lg:top-6">
        <DraftIssues title={latest.issues.length ? t("report.issues", { count: latest.issues.length }) : t("report.noIssues")} draft={latest}>
          {removed > 0 ? t("report.removed", { count: removed }) : null}
        </DraftIssues>
      </aside>
    </div>
  );
}

function DraftSteps({ drafts }: { drafts: readonly LearnDraft[] }) {
  const { t } = useTranslation("learn");
  // The latest six are enough to see the way up, and still fit on a phone.
  const shown = drafts.slice(-6);
  return (
    <ol className="flex h-36 max-w-lg items-end gap-2" aria-label={t("report.steps")}>
      {shown.map(({ draftNo, overallBand }) => (
        <li key={draftNo} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center text-xs text-muted-foreground">
          <span className="text-base font-bold text-foreground tabular-nums">{overallBand.toFixed(1)}</span>
          <span aria-hidden="true" className="my-1 block rounded-t-lg bg-primary" style={{ height: `${((overallBand - 3) / 6) * 70}%` }} />
          {t("report.draftNo", { no: draftNo })}
        </li>
      ))}
    </ol>
  );
}

/** What Mèo Cam underlined: where, why, and which lesson helps. Never the corrected sentence. */
export function DraftIssues({ title, draft, children }: { title: string; draft: LearnDraft; children?: string | null }) {
  const { t } = useTranslation("learn");
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children ? <p className="mt-1 text-sm text-success-soft-foreground">{children}</p> : null}
      {draft.issues.length ? (
        <ol className="mt-4 space-y-4">
          {draft.issues.map(({ kind, quote, problem, hint }, i) => {
            const lessonId = LEARN_ISSUE_LESSONS[kind];
            return (
              <li key={`${i}-${quote}`} className="border-t pt-4 text-sm first:border-t-0 first:pt-0">
                <Badge variant="danger">{t(`issues.${kind}`)}</Badge>
                <p lang="en" className="mt-1.5 font-serif text-base underline decoration-pen decoration-wavy underline-offset-4">{quote}</p>
                <p className="mt-1.5">{problem}</p>
                <p className="mt-1 text-muted-foreground">
                  {hint} {lessonId ? <span className="font-medium">{t("report.seeLesson", { id: lessonId })}</span> : null}
                </p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">{draft.praise}</p>
      )}
    </section>
  );
}
