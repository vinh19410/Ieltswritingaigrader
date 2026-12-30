import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ZoomIn } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WritingQuestion } from "../writing-questions";
import type { WritingGuideResponse } from "@writebuddy/contracts";
import { writingGuideQueryOptions } from "../../server-state-query-options";
import { QuestionImage } from "../question-preview-dialog";
import { Badge } from "../ui/badge";
import { ScrollArea } from "../ui/scroll-area";
import { GuideSection } from "./writing-guide-section-primitives";
import { WritingGuideSectionsView } from "./writing-guide-section-views";
import { ZoomableImageDialog } from "./zoomable-image-dialog";

interface WritingGuidePanelProps {
  question: WritingQuestion | null;
}

export function WritingGuidePanel({ question }: WritingGuidePanelProps) {
  const { t } = useTranslation("studio");
  const [imageZoomed, setImageZoomed] = useState(false);
  const guideQuery = useQuery(writingGuideQueryOptions(question?.id));
  const guide: WritingGuideResponse | null = guideQuery.data ?? null;
  const loading = guideQuery.isLoading;
  const error = guideQuery.isError;

  if (!question) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-sm text-muted-foreground text-center">
          {t("guide.noQuestion")}
        </p>
      </div>
    );
  }

  const isCustom = question.id === 'custom';
  const isTask1 = question.task === "task1";

  return (
    // Named container on a full-pane wrapper (not the padded inner box) so the
    // container query measures the whole guide pane: stacked below 272px,
    // label-beside-hint row at 272px and up.
    <div className="@container/guide h-full">
      <ScrollArea className="h-full">
        <div className="space-y-5 p-4">
          {/* Question prompt */}
          <p lang="en" className="rounded-lg border bg-card p-3 text-sm leading-6 break-words whitespace-pre-line text-foreground">
            {question.prompt}
          </p>

          {/* Question image if available (Task 1 only) — click to zoom */}
          {isTask1 && question.imageUrl && (
            <>
              <button
                type="button"
                onClick={(event) => {
                  // Safari does not focus a clicked button, and the dialog hands focus back to it.
                  event.currentTarget.focus();
                  setImageZoomed(true);
                }}
                className="block w-full cursor-zoom-in text-left rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <QuestionImage src={question.imageUrl} title={question.title} className="object-contain" />
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-xs">
                  <ZoomIn className="size-3.5" aria-hidden="true" />
                  {t("zoom.open")}
                </span>
              </button>

              <ZoomableImageDialog
                open={imageZoomed}
                onOpenChange={setImageZoomed}
                src={question.imageUrl}
                alt={question.title}
              />
            </>
          )}

          {/* Writing guide — hidden for custom questions */}
          {!isCustom && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">{t("guide.heading")}</h3>
                {guide && !error && <Badge variant="success">{t("guide.forQuestion")}</Badge>}
                {error && <Badge variant="secondary">{t("guide.general")}</Badge>}
              </div>

              {loading ? (
                <GuideSkeleton />
              ) : guide && !error ? (
                <WritingGuideSectionsView sections={guide.sections} />
              ) : isTask1 ? (
                <Task1Guide questionType={question.type} />
              ) : (
                <Task2Guide questionType={question.type} />
              )}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function GuideSkeleton() {
  const { t } = useTranslation("studio");
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        {t("guide.loading")}
      </p>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-4 w-32 animate-pulse rounded bg-muted" />
          <div className="ml-2 space-y-1.5 border-l-2 border-muted pl-2">
            <div className="h-3 w-full animate-pulse rounded bg-muted" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Task1Guide({ questionType }: { questionType: string }) {
  const { t } = useTranslation("studio");
  return (
    <div className="space-y-4 text-sm">
      <GuideSection title={`1. ${t("guide.sections.introduction")}`}>
        <p>{t("guide.fallback.task1.intro")}</p>
      </GuideSection>

      <GuideSection title={`2. ${t("guide.sections.overview")}`}>
        <p>{t("guide.fallback.task1.overview")}</p>
        <p className="mt-1 text-muted-foreground">{t("guide.fallback.task1.overviewWarning")}</p>
      </GuideSection>

      <GuideSection title={`3. ${t("guide.fallback.task1.body1Title")}`}>
        <p>{t("guide.fallback.task1.body1")}</p>
      </GuideSection>

      <GuideSection title={`4. ${t("guide.fallback.task1.body2Title")}`}>
        <p>{t("guide.fallback.task1.body2")}</p>
      </GuideSection>

      {questionType && (
        <div className="rounded-lg border border-brand-soft-border bg-brand-soft p-3">
          <p className="text-xs font-medium text-brand-soft-foreground">
            {t("guide.fallback.chartType", { type: questionType })}
          </p>
        </div>
      )}
    </div>
  );
}

/** Question types that share one general outline; anything else gets the opinion outline. */
const TASK2_OUTLINES: Record<string, string> = {
  opinion: "opinion",
  "agree or disagree": "opinion",
  discussion: "discussion",
  advantages: "advantages",
  "advantages and disadvantages": "advantages",
  "problem-solution": "problemSolution",
  "causes, problems and solutions": "problemSolution",
  "two-part question": "twoPart",
  "positive or negative development": "development",
};

function Task2Guide({ questionType }: { questionType: string }) {
  const { t } = useTranslation("studio");
  const outline = `guide.fallback.task2.${TASK2_OUTLINES[questionType] ?? "opinion"}`;

  return (
    <div className="space-y-4 text-sm">
      <GuideSection title={`1. ${t("guide.sections.introduction")}`}>
        <p>{t(`${outline}.intro`)}</p>
      </GuideSection>

      <GuideSection title="2. Body 1">
        <p>{t(`${outline}.body1`)}</p>
      </GuideSection>

      <GuideSection title="3. Body 2">
        <p>{t(`${outline}.body2`)}</p>
      </GuideSection>

      <GuideSection title={`4. ${t("guide.sections.conclusion")}`}>
        <p>{t(`${outline}.conclusion`)}</p>
      </GuideSection>
    </div>
  );
}
