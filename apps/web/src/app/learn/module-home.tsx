import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  LEARN_STEPS,
  LEARN_TASK_IDS,
  getLearnGate,
  getLearnTaskDrafts,
  getNextLearnStep,
  isLearnStepDone,
  isLearnTaskId,
  type LearnModuleState,
  type LearnStepId,
} from "@writebuddy/contracts";
import { useUser } from "../auth/auth-context";
import { ErrorState } from "../components/error-state";
import { PageHeader } from "../components/page-header";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { cn } from "../components/ui/utils";
import { MODULE_STEP_TEXT } from "./content/course-map";
import type { QuotedNote } from "./content/lesson-types";
import { SAMPLE_SENTENCE, TARGET_NOTES, TARGET_SENTENCE } from "./content/mark-notes";
import { CourseMap } from "./course-map";
import { learnModuleQueryOptions } from "./learn-api";
import { getLearnerSentence } from "./learner-sentence";
import { LearnSkeleton } from "./learn-step-page";
import { MarkedSentence, PAPER_SENTENCE, PaperSheet, PenNote, QuotedText } from "./lesson-parts";
import { ModuleGate } from "./module-gate";
import { ReminderPicker } from "./reminder-picker";
import { getMarkKinds } from "./sentence-marks";
import { StepLink } from "./step-link";

export type LearnView = "module" | "course";

export function LearnHome({ view }: { view: LearnView }) {
  const { t } = useTranslation("learn");
  const { user } = useUser();
  const { data: module, isError, isFetching, refetch } = useQuery(learnModuleQueryOptions(user?.id));

  if (!module) {
    return isError ? (
      <ErrorState
        title={t("loadFailed.title")}
        description={t("loadFailed.text")}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    ) : (
      <LearnSkeleton />
    );
  }

  return (
    <>
      <nav aria-label={t("home.views")} className="flex gap-1 self-start rounded-xl bg-muted p-1">
        {(["module", "course"] as const).map((option) => (
          <Link
            key={option}
            to="/learn"
            search={option === "course" ? { view: "course" } : {}}
            aria-current={view === option ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-muted-foreground hover:text-foreground",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              view === option && "bg-card text-foreground shadow-sm",
            )}
          >
            {t(`home.${option}View`)}
          </Link>
        ))}
      </nav>
      {view === "course" ? <CourseMap module={module} /> : <ModuleOverview module={module} />}
    </>
  );
}

function ModuleOverview({ module }: { module: LearnModuleState }) {
  const { t } = useTranslation("learn");
  const nextStep = getNextLearnStep(module);
  const gate = getLearnGate(module);

  return (
    <>
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            {t("home.title")}
            <Badge variant="brand">Beta</Badge>
          </span>
        }
        description={t("home.lead")}
      />
      {gate.isOpen ? <ModuleComplete module={module} /> : <SentencePanel module={module} nextStep={nextStep} />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="learn-path">
          <h2 id="learn-path" className="mb-3 text-lg font-semibold">{t("home.path")}</h2>
          <ol className="space-y-2.5">
            {LEARN_STEPS.map((stepId) => (
              <PathItem key={stepId} stepId={stepId} isDone={isLearnStepDone(stepId, module)} isNext={stepId === nextStep} />
            ))}
          </ol>
        </section>
        <div className="space-y-6">
          <ModuleGate gate={gate} hasFinishedSteps={nextStep === null} />
          {module.reminderAt ? <ReminderPicker reminderAt={module.reminderAt} /> : null}
        </div>
      </div>
    </>
  );
}

/** The sentence that the module improves, next to the button that goes on with it. */
function SentencePanel({ module, nextStep }: { module: LearnModuleState; nextStep: LearnStepId | null }) {
  const { t } = useTranslation("learn");
  const [isTargetShown, setIsTargetShown] = useState(false);
  const [note, setNote] = useState<QuotedNote | null>(null);
  const own = getLearnerSentence(module);
  const sentence = own ?? SAMPLE_SENTENCE;
  const marksLeft = getMarkKinds(sentence).length;

  return (
    <PaperSheet label={t("home.sentenceLabel")}>
      {isTargetShown ? (
        <>
          <Badge variant="success">Band 7.5</Badge>
          <p className={cn(PAPER_SENTENCE, "mt-2")}>
            <QuotedText text={TARGET_SENTENCE} notes={TARGET_NOTES} active={note} onSelect={setNote} tone="good" />
          </p>
          <div aria-live="polite"><PenNote tone="good">{note?.note ?? t("home.targetNote")}</PenNote></div>
        </>
      ) : (
        <>
          <Badge variant={marksLeft ? "danger" : "success"}>
            {t(own ? "home.yourSentence" : "home.sampleSentence")} ·{" "}
            {marksLeft ? t("home.marksLeft", { count: marksLeft }) : t("home.noMarks")}
          </Badge>
          <div className="mt-2">
            <MarkedSentence
              key={sentence}
              sentence={sentence}
              idleNote={marksLeft ? t("home.marksNote") : t("sentence.nothingToMark")}
            />
          </div>
        </>
      )}
      <div className="mt-5 flex flex-wrap gap-3 font-sans">
        {nextStep ? (
          <Button asChild size="lg">
            <StepLink stepId={nextStep}>{t("home.enter", { step: t(`steps.${nextStep.replace(".", "-")}`) })}</StepLink>
          </Button>
        ) : null}
        <Button type="button" size="lg" variant="outline" aria-pressed={isTargetShown} onClick={() => setIsTargetShown(!isTargetShown)}>
          {t(isTargetShown ? "home.showOwn" : "home.showTarget")}
        </Button>
      </div>
    </PaperSheet>
  );
}

function PathItem({ stepId, isDone, isNext }: { stepId: LearnStepId; isDone: boolean; isNext: boolean }) {
  const { t } = useTranslation("learn");
  const { title, description } = MODULE_STEP_TEXT[stepId];
  const content = (
    <>
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full border-2 text-sm font-bold tabular-nums",
          isDone ? "border-success-soft-foreground bg-success-soft text-success-soft-foreground"
            : isNext ? "border-primary bg-primary text-primary-foreground"
              : "border-border-strong text-muted-foreground",
        )}
      >
        {isDone ? <Check className="size-5" aria-hidden="true" /> : isLearnTaskId(stepId) ? t("home.taskMarker") : stepId}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
      <Badge variant={isDone ? "success" : isNext ? "brand" : "secondary"} className="max-sm:hidden">
        {isDone ? t("home.done") : isNext ? t("home.next") : t("home.locked")}
      </Badge>
      {isDone || isNext ? null : <span className="sr-only sm:hidden">{t("home.locked")}</span>}
    </>
  );
  const className = "flex w-full items-center gap-3.5 rounded-xl border bg-card px-4 py-3 text-left";

  return (
    <li>
      {isDone || isNext ? (
        <StepLink
          stepId={stepId}
          className={cn(
            className,
            "transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            isNext && "border-primary",
          )}
        >
          {content}
        </StepLink>
      ) : (
        <div className={cn(className, "opacity-75")}>{content}</div>
      )}
    </li>
  );
}

/** How far one sentence and one paragraph have come. */
function ModuleComplete({ module }: { module: LearnModuleState }) {
  const { t } = useTranslation("learn");
  const first = module.lessons.find((lesson) => lesson.lessonId === "1.1")?.sentence ?? null;
  const latest = getLearnerSentence(module) ?? SAMPLE_SENTENCE;
  const drafts = LEARN_TASK_IDS.flatMap((taskId) => getLearnTaskDrafts(module, taskId));

  const firstBand = drafts[0]!.overallBand;
  const lastBand = drafts.at(-1)!.overallBand;

  return (
    <PaperSheet>
      <Badge variant="success">{t("complete.badge")}</Badge>
      <h2 className="mt-2 text-2xl font-bold">{t("complete.title")}</h2>
      {first && first !== latest ? (
        <p lang="en" className="mt-3 font-serif text-lg text-muted-foreground line-through decoration-pen">{first}</p>
      ) : null}
      <p lang="en" className={cn(PAPER_SENTENCE, "mt-2")}>{latest}</p>
      <PenNote tone="good">
        {lastBand > firstBand
          ? t("complete.bands", { first: firstBand.toFixed(1), last: lastBand.toFixed(1) })
          : t("complete.drafts", { count: drafts.length })}
      </PenNote>
      <p className="mt-4 text-muted-foreground">{t("complete.moduleTwo")}</p>
      <Button asChild size="lg" className="mt-4"><Link to="/questions">{t("complete.practise")}</Link></Button>
    </PaperSheet>
  );
}
