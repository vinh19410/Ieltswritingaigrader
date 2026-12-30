import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  LEARN_DRAFT_MAX_LENGTH,
  LEARN_DRAFT_MIN_WORDS,
  LEARN_DRAFT_QUESTIONS,
  LEARN_PARAPHRASE_MAX_LENGTH,
  LEARN_PARAPHRASE_PROMPTS,
  countLearnWords,
  getLearnTaskDrafts,
  type LearnDraft,
  type LearnModuleState,
  type LearnTaskId,
} from "@writebuddy/contracts";
import { useRemainingGradings } from "../components/app-sidebar-menu";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { useOpenEditor } from "../open-draft";
import { MODULE_STEP_TEXT } from "./content/course-map";
import { DraftIssues, DraftReport } from "./draft-report";
import { loadUnsentDraft, saveUnsentDraft, type UnsentDraft } from "./draft-storage";
import { formatClock } from "./format-clock";
import { MascotFigure, StepHeading } from "./lesson-parts";
import { QuotaDialog } from "./quota-dialog";
import { useDraftGrading } from "./use-draft-grading";

const WORD_RANGE: Record<LearnTaskId, string> = { c1: "100–120", c2: "120–140" };
/** Only the second task is written against the clock, and only its first draft. */
const TIME_LIMIT_SECONDS = 22 * 60;

/** Write, get graded, rewrite: the whole life of a graded task. */
export function DraftStudio({ taskId, module, userId }: {
  taskId: LearnTaskId;
  module: LearnModuleState;
  userId: string;
}) {
  const { t } = useTranslation("learn");
  const drafts = getLearnTaskDrafts(module, taskId);
  const draftNo = drafts.length + 1;
  const [editedNo, setEditedNo] = useState(() =>
    drafts.length === 0 || loadUnsentDraft(localStorage, userId, taskId, drafts) ? draftNo : null);
  const gradings = useRemainingGradings();
  const grading = useDraftGrading(taskId, module, userId);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-12">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm font-medium text-muted-foreground">{MODULE_STEP_TEXT[taskId].title}</p>
        {gradings ? <Badge variant="brand">{t("draft.gradingsLeft", gradings)}</Badge> : null}
      </div>
      {editedNo === draftNo || grading.isGrading ? (
        <DraftEditor
          key={draftNo}
          taskId={taskId}
          userId={userId}
          draftNo={draftNo}
          drafts={drafts}
          grading={grading}
          onShowReport={() => setEditedNo(null)}
        />
      ) : (
        <DraftReport taskId={taskId} drafts={drafts} module={module} onRewrite={() => setEditedNo(draftNo)} />
      )}
      <QuotaDialog
        isOpen={grading.problem === "quota"}
        onClose={grading.dismissProblem}
        resetAt={grading.resetAt}
        drafts={drafts}
      />
    </div>
  );
}

function DraftEditor({ taskId, userId, draftNo, drafts, grading, onShowReport }: {
  taskId: LearnTaskId;
  userId: string;
  draftNo: number;
  drafts: readonly LearnDraft[];
  grading: ReturnType<typeof useDraftGrading>;
  onShowReport: () => void;
}) {
  const { t } = useTranslation("learn");
  const fieldId = useId();
  const previous = drafts.at(-1) ?? null;
  const [draft, setDraft] = useState<UnsentDraft>(() =>
    loadUnsentDraft(localStorage, userId, taskId, drafts) ?? {
      draftNo,
      content: previous?.content ?? "",
      paraphrases: LEARN_PARAPHRASE_PROMPTS.map((_, i) => previous?.paraphrases[i] ?? ""),
      startedAt: null,
    });
  const [error, setError] = useState<string | null>(null);
  const { isGrading, problem } = grading;
  const hasParaphrases = taskId === "c1";
  const isUnchanged = previous !== null && draft.content.trim() === previous.content
    && (!hasParaphrases || draft.paraphrases.every((text, i) => text.trim() === previous.paraphrases[i]));
  useOpenEditor(isUnchanged ? [] : [draft.content, ...(hasParaphrases ? draft.paraphrases : [])]);

  const change = (patch: Partial<UnsentDraft>) => {
    const next = { ...draft, ...patch, startedAt: draft.startedAt ?? Date.now() };
    setDraft(next);
    setError(null);
    saveUnsentDraft(localStorage, userId, taskId, next);
  };

  const words = countLearnWords(draft.content);
  const submit = () => {
    if (hasParaphrases && draft.paraphrases.some((text) => !text.trim())) return setError(t("draft.fillParaphrases"));
    if (words < LEARN_DRAFT_MIN_WORDS) return setError(t("draft.tooShort", { count: LEARN_DRAFT_MIN_WORDS }));
    if (isUnchanged) return setError(t("draft.unchanged"));
    grading.submit({
      draftNo,
      content: draft.content.trim(),
      ...(hasParaphrases ? { paraphrases: draft.paraphrases.map((text) => text.trim()) } : {}),
    });
  };
  const message = error
    ?? (problem === "failed" ? t("draft.failed") : problem === "unknown" ? t("draft.unknown") : null);

  const fieldProps = { lang: "en", spellCheck: false, autoComplete: "off", autoCorrect: "off", disabled: isGrading } as const;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section>
        <StepHeading
          title={previous ? t("draft.rewriteTitle", { no: draftNo }) : t(`draft.${taskId}.title`)}
          lead={previous ? t("draft.rewriteLead") : t(`draft.${taskId}.lead`)}
        />
        {hasParaphrases ? (
          <ol className="mb-8 space-y-5">
            {LEARN_PARAPHRASE_PROMPTS.map((prompt, i) => (
              <li key={prompt}>
                <label htmlFor={`${fieldId}-${i}`} lang="en" className="mb-1.5 block font-serif text-lg">
                  {i + 1}. {prompt}
                </label>
                <Textarea
                  {...fieldProps}
                  id={`${fieldId}-${i}`}
                  rows={2}
                  maxLength={LEARN_PARAPHRASE_MAX_LENGTH}
                  value={draft.paraphrases[i]}
                  onChange={(event) =>
                    change({ paraphrases: draft.paraphrases.map((text, j) => (j === i ? event.target.value : text)) })}
                  className="font-serif text-base"
                />
              </li>
            ))}
          </ol>
        ) : null}
        <p lang="en" className="mb-4 rounded-xl border-l-4 border-l-primary bg-brand-soft px-4 py-3 font-serif text-lg text-brand-soft-foreground">
          {LEARN_DRAFT_QUESTIONS[taskId]}
        </p>
        <label htmlFor={`${fieldId}-content`} className="mb-2 block font-semibold">{t("draft.label")}</label>
        <Textarea
          {...fieldProps}
          id={`${fieldId}-content`}
          rows={12}
          maxLength={LEARN_DRAFT_MAX_LENGTH}
          value={draft.content}
          onChange={(event) => change({ content: event.target.value })}
          aria-invalid={error !== null}
          aria-describedby={`${fieldId}-words`}
          className="font-serif text-lg leading-relaxed"
        />
        {message ? <p role="alert" className="mt-3 text-sm text-danger-soft-foreground">{message}</p> : null}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span id={`${fieldId}-words`} className="text-sm text-muted-foreground tabular-nums">
            {t("draft.words", { count: words, range: WORD_RANGE[taskId] })}
          </span>
          <div className="flex flex-wrap gap-3">
            {previous && !isGrading ? (
              <Button type="button" size="lg" variant="outline" onClick={onShowReport}>
                {t("draft.showReport", { no: previous.draftNo })}
              </Button>
            ) : null}
            <Button type="button" size="lg" onClick={submit} disabled={isGrading}>
              {isGrading ? t("draft.grading") : t("draft.submit", { no: draftNo })}
            </Button>
          </div>
        </div>
        {isGrading ? (
          <div role="status" className="mt-5 flex items-center gap-4 rounded-xl border bg-card p-4">
            <MascotFigure pose="think" className="w-14 animate-pulse motion-reduce:animate-none" />
            <p>{t("draft.gradingNote")}</p>
          </div>
        ) : null}
      </section>
      <aside className="space-y-5 lg:sticky lg:top-6">
        {taskId === "c2" && !previous ? <DraftClock startedAt={draft.startedAt} /> : null}
        {previous ? (
          <DraftIssues title={t("draft.issuesOf", { no: previous.draftNo })} draft={previous} />
        ) : (
          <section className="rounded-xl border bg-card p-5">
            <h2 className="text-lg font-semibold">{t("draft.rules")}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
              {(t(`draft.${taskId}.rules`, { returnObjects: true }) as string[]).map((rule) => <li key={rule}>{rule}</li>)}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}

/** Runs from the first character and only reminds: nothing is ever locked. */
function DraftClock({ startedAt }: { startedAt: number | null }) {
  const { t } = useTranslation("learn");
  const [now, setNow] = useState(() => Date.now());
  const isRunning = startedAt !== null;
  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);
  const elapsed = isRunning ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  const isOver = elapsed >= TIME_LIMIT_SECONDS;

  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-sm text-muted-foreground">{t("timeLeft")}</h2>
      <p role="timer" className="text-4xl font-bold tabular-nums">{formatClock(Math.max(0, TIME_LIMIT_SECONDS - elapsed))}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {t(isOver ? "draft.clock.over" : isRunning ? "draft.clock.running" : "draft.clock.waiting")}
      </p>
    </section>
  );
}
