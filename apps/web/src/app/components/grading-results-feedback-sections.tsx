import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, FilePlus2, PencilLine } from "lucide-react";
import type { GrammarError } from "@writebuddy/contracts";
import type { QuestionSummary } from "../app-flow-store";
import type { EssayAnnotationModel, EssayAnnotationSelection } from "./essay-annotation-view";
import { EssayAnnotationView } from "./essay-annotation-view";
import { QuestionImage } from "./question-preview-dialog";
import { ShareSubmissionDialog } from "./share-submission-dialog";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { cn } from "./ui/utils";

/** Exported for reuse in the sticky header (RT10) — avoid duplicating task/type label formatting. */
export function getTaskLabel(task: QuestionSummary["task"]): string {
  return task === "task1" ? "Task 1" : "Task 2";
}

export function formatEssayTypeLabel(type: string): string {
  return type ? `${type[0].toUpperCase()}${type.slice(1)}` : type;
}

const LONG_PROMPT_LENGTH = 180;

export function QuestionSummarySection({
  question,
  showIdentity,
}: {
  question: QuestionSummary;
  /** Title and type badges, for surfaces without a header that already names the question. */
  showIdentity: boolean;
}) {
  const { t } = useTranslation(["common", "results"]);
  const [expanded, setExpanded] = useState(false);
  const bodyId = useId();
  const canCollapse = Boolean(question.imageUrl) || question.prompt.length > LONG_PROMPT_LENGTH;
  const isOpen = expanded || !canCollapse;

  return (
    <Card className="gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-base leading-6 font-semibold">{t("common:grading.questionSummary")}</h2>
        {canCollapse && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? t("results:question.collapse") : t("results:question.expand")}
            <ChevronDown
              className={cn("transition-transform", expanded && "rotate-180")}
              aria-hidden="true"
            />
          </Button>
        )}
      </div>
      {showIdentity && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 text-sm font-semibold">{question.title}</p>
          <Badge variant="secondary">{getTaskLabel(question.task)}</Badge>
          <Badge variant="outline">{formatEssayTypeLabel(question.type)}</Badge>
        </div>
      )}
      <div id={bodyId} className="space-y-3">
        <p
          lang="en"
          className={cn(
            "max-w-[80ch] text-sm leading-5.5 break-words",
            isOpen ? "whitespace-pre-line" : "line-clamp-2",
          )}
        >
          {question.prompt}
        </p>
        {isOpen && question.imageUrl && (
          <QuestionImage
            src={question.imageUrl}
            title={question.title}
            className="max-h-96 object-contain"
          />
        )}
      </div>
    </Card>
  );
}

/** Last child of a scroll area: marks that there is more below. At the end it is only the bottom padding. */
function MoreBelowHint() {
  const endRef = useRef<HTMLDivElement>(null);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  useEffect(() => {
    const end = endRef.current;
    if (!end) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHasMoreBelow(!entry.isIntersecting),
      // Sizes are rounded, so the end may stay a pixel out of reach.
      { root: end.parentElement, rootMargin: "0px 0px 4px 0px" },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none sticky bottom-0 -mt-5 flex h-10 items-end justify-center pb-2",
          hasMoreBelow && "bg-linear-to-t from-card to-transparent",
        )}
      >
        {hasMoreBelow && (
          <span className="rounded-full border bg-card p-1 text-muted-foreground shadow-sm">
            <ChevronDown className="size-4" />
          </span>
        )}
      </div>
      <div ref={endRef} />
    </>
  );
}

export function AnnotatedEssaySection({
  content,
  errors,
  model,
  activeAnnotationId,
  onAnnotationSelect,
  onShowInList,
  className,
}: {
  content: string;
  errors: GrammarError[];
  model: EssayAnnotationModel;
  activeAnnotationId: string | null;
  onAnnotationSelect?: (annotation: EssayAnnotationSelection) => boolean;
  onShowInList?: (annotation: EssayAnnotationSelection) => void;
  className?: string;
}) {
  const { t } = useTranslation(["common", "results"]);
  const hasHighlights = model.matchedCount > 0;

  return (
    <Card className={cn("min-w-0 gap-0", className)}>
      <div className="shrink-0 space-y-0.5 border-b px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base leading-6 font-semibold">
            {t("common:grading.annotatedEssay")}
          </h2>
          {hasHighlights && (
            <Badge variant="danger">
              {t("common:grading.instances", { count: model.matchedCount })}
            </Badge>
          )}
        </div>
        {hasHighlights && (
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">
            {t("results:errors.essayHint")}
          </p>
        )}
      </div>
      {/* Without highlights nothing inside takes focus, so the scroll area itself must. */}
      <div
        tabIndex={hasHighlights ? undefined : 0}
        className="min-h-0 scroll-pb-10 overflow-y-auto px-5 pt-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div className="space-y-3">
          {/*
            An empty errors array (clean essay, or server-side quote alignment
            dropped every paraphrased quote) also yields matchedCount === 0, so
            the mismatch warning must be gated on annotations actually existing.
          */}
          {model.items.length === 0 && (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
              {t("common:grading.noErrorAnnotations")}
            </p>
          )}
          {model.items.length > 0 && !hasHighlights && (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
              {t("common:grading.noMatchedAnnotations")}
            </p>
          )}
          <EssayAnnotationView
            content={content}
            errors={errors}
            model={model}
            activeAnnotationId={activeAnnotationId}
            onAnnotationSelect={onAnnotationSelect}
            onShowInList={onShowInList}
          />
        </div>
        <MoreBelowHint />
      </div>
    </Card>
  );
}

export function ResultShareTopBar({
  submissionId,
  actions,
}: {
  submissionId: string;
  /** Optional CTAs rendered before Share (e.g. Export PDF), same row on sm+. */
  actions?: ReactNode;
}) {
  const { t } = useTranslation("common");

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <h2 className="text-lg leading-6.5 font-bold">
        {t("grading.resultsTitle")}
      </h2>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        {actions}
        <ShareSubmissionDialog
          submissionId={submissionId}
          triggerVariant="default"
          triggerClassName="sm:w-auto sm:flex-none"
        />
      </div>
    </div>
  );
}

export function ResultActionsSection({
  onNewEssay,
  onReviseEssay,
  submissionId,
  readOnly = false,
}: {
  onNewEssay?: () => void;
  onReviseEssay?: () => void;
  submissionId?: string;
  readOnly?: boolean;
}) {
  const { t } = useTranslation("common");

  if (readOnly) return null;

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      {submissionId ? (
        <ShareSubmissionDialog submissionId={submissionId} triggerVariant="outline" />
      ) : null}
      {onReviseEssay ? (
        <Button type="button" onClick={onReviseEssay} variant="outline" className="w-full sm:flex-1">
          <PencilLine aria-hidden="true" />
          {t("grading.reviseEssay")}
        </Button>
      ) : null}
      {onNewEssay ? (
        <Button type="button" onClick={onNewEssay} variant="default" className="w-full sm:flex-1">
          <FilePlus2 aria-hidden="true" />
          {t("grading.newEssay")}
        </Button>
      ) : null}
    </div>
  );
}
