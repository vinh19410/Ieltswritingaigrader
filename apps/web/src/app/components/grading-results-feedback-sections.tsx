import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronsUpDown, ClipboardList, FilePlus2, PencilLine, TriangleAlert } from "lucide-react";
import type { GrammarError, InlineErrorCriterion } from "@writebuddy/contracts";
import type { QuestionSummary } from "../app-flow-store";
import type { EssayAnnotationModel } from "./essay-annotation-view";
import { EssayAnnotationView } from "./essay-annotation-view";
import { ShareSubmissionDialog } from "./share-submission-dialog";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { cn } from "./ui/utils";

/** Exported for reuse in the sticky header (RT10) — avoid duplicating task/type label formatting. */
export function getTaskLabel(task: QuestionSummary["task"]): string {
  return task === "task1" ? "Task 1" : "Task 2";
}

export function formatEssayTypeLabel(type: string): string {
  return type ? `${type[0].toUpperCase()}${type.slice(1)}` : type;
}

export function QuestionSummarySection({ question }: { question: QuestionSummary }) {
  const { t } = useTranslation("common");
  const [expanded, setExpanded] = useState(false);
  const shouldCollapse = question.prompt.length > 260;

  return (
    <Card className="h-full">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              {t("grading.questionSummary")}
            </CardTitle>
            <h2 className="text-base font-semibold leading-snug">{question.title}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{getTaskLabel(question.task)}</Badge>
            <Badge variant="outline">{formatEssayTypeLabel(question.type)}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 border-t pt-4">
        {question.imageUrl && (
          <img
            src={question.imageUrl}
            alt={question.title}
            className="w-full max-h-64 rounded-md border object-contain"
          />
        )}
        <p
          className={cn(
            "text-sm leading-relaxed text-muted-foreground",
            shouldCollapse && !expanded && "max-h-24 overflow-hidden"
          )}
        >
          {question.prompt}
        </p>
        {shouldCollapse && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2"
            onClick={() => setExpanded((current) => !current)}
          >
            <ChevronsUpDown className="mr-2 h-4 w-4" />
            {expanded ? t("grading.showLess") : t("grading.showMore")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function AnnotatedEssaySection({
  content,
  errors,
  model,
  activeAnnotationId,
  onAnnotationSelect,
}: {
  content: string;
  errors: GrammarError[];
  model: EssayAnnotationModel;
  activeAnnotationId: string | null;
  onAnnotationSelect?: (annotation: { id: string; criterion?: InlineErrorCriterion }) => void;
}) {
  const { t } = useTranslation("common");

  return (
    <Card className="h-full">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-lg">{t("grading.annotatedEssay")}</CardTitle>
          {model.matchedCount > 0 && (
            <Badge variant="destructive" className="gap-1">
              <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
              {t("grading.instances", { count: model.matchedCount })}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 border-t pt-4">
        {/*
          An empty errors array (clean essay, or server-side quote alignment
          dropped every paraphrased quote) also yields matchedCount === 0, so
          the mismatch warning must be gated on annotations actually existing.
        */}
        {model.items.length === 0 && (
          <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
            {t("grading.noErrorAnnotations")}
          </p>
        )}
        {model.items.length > 0 && model.matchedCount === 0 && (
          <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
            {t("grading.noMatchedAnnotations")}
          </p>
        )}
        <EssayAnnotationView
          content={content}
          errors={errors}
          model={model}
          activeAnnotationId={activeAnnotationId}
          onAnnotationSelect={onAnnotationSelect}
        />
      </CardContent>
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
      <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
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
    <div className="flex flex-col gap-3 lg:col-span-2 sm:flex-row">
      {submissionId ? (
        <ShareSubmissionDialog submissionId={submissionId} triggerVariant="outline" />
      ) : null}
      {onReviseEssay ? (
        <Button type="button" onClick={onReviseEssay} variant="outline" className="w-full sm:flex-1">
          <PencilLine aria-hidden="true" className="mr-2 h-4 w-4" />
          {t("grading.reviseEssay")}
        </Button>
      ) : null}
      {onNewEssay ? (
        <Button type="button" onClick={onNewEssay} variant="default" className="w-full sm:flex-1">
          <FilePlus2 aria-hidden="true" className="mr-2 h-4 w-4" />
          {t("grading.newEssay")}
        </Button>
      ) : null}
    </div>
  );
}
