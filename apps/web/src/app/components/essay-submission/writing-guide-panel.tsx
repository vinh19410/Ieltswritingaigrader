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

          {/* Question image if available — click to zoom */}
          {question.imageUrl && (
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
  return (
    <div className="space-y-4 text-sm">
      <GuideSection title="1. Giới thiệu">
        <p>Paraphrase lại đề bài, nêu tổng quan về dữ liệu được trình bày.</p>
      </GuideSection>

      <GuideSection title="2. Tổng quan">
        <p>Nêu 2–3 câu tóm tắt đặc điểm chính (cao nhất/thấp nhất, xu hướng, giống/khác). Không viết số liệu. Số để phần Body.</p>
        <p className="mt-1 text-muted-foreground">
          Đây là phần quan trọng nhất — thiếu Overview sẽ bị trừ điểm nặng.
        </p>
      </GuideSection>

      <GuideSection title="3. Chi tiết Body 1">
        <p>Mô tả chi tiết nhóm dữ liệu thứ nhất với số liệu cụ thể.</p>
      </GuideSection>

      <GuideSection title="4. Chi tiết Body 2">
        <p>Mô tả chi tiết nhóm dữ liệu thứ hai, so sánh nếu phù hợp.</p>
      </GuideSection>

      {questionType && (
        <div className="rounded-lg border border-brand-soft-border bg-brand-soft p-3">
          <p className="text-xs font-medium text-brand-soft-foreground">
            Loại biểu đồ: {questionType}
          </p>
        </div>
      )}
    </div>
  );
}

function Task2Guide({ questionType }: { questionType: string }) {
  const guideByType: Record<string, { intro: string; body1: string; body2: string; conclusion: string }> = {
    opinion: {
      intro: "Paraphrase đề bài + nêu rõ quan điểm của bạn (agree/disagree).",
      body1: "Lý do chính ủng hộ quan điểm của bạn + ví dụ cụ thể.",
      body2: "Lý do phụ hoặc phản biện quan điểm đối lập + giải thích.",
      conclusion: "Tóm tắt lại quan điểm, nhấn mạnh ý chính.",
    },
    "agree or disagree": {
      intro: "Paraphrase đề bài + nêu rõ quan điểm của bạn (agree/disagree).",
      body1: "Lý do chính ủng hộ quan điểm của bạn + ví dụ cụ thể.",
      body2: "Lý do phụ hoặc phản biện quan điểm đối lập + giải thích.",
      conclusion: "Tóm tắt lại quan điểm, nhấn mạnh ý chính.",
    },
    discussion: {
      intro: "Paraphrase đề bài + nêu cả hai quan điểm sẽ được thảo luận.",
      body1: "Trình bày quan điểm thứ nhất + lý do + ví dụ.",
      body2: "Trình bày quan điểm thứ hai + lý do + ví dụ.",
      conclusion: "Nêu quan điểm cá nhân của bạn.",
    },
    advantages: {
      intro: "Paraphrase đề bài + giới thiệu sẽ phân tích lợi/hại.",
      body1: "Các lợi ích (advantages) + giải thích + ví dụ.",
      body2: "Các bất lợi (disadvantages) + giải thích + ví dụ.",
      conclusion: "Đánh giá lợi ích có vượt trội hơn bất lợi không.",
    },
    "advantages and disadvantages": {
      intro: "Paraphrase đề bài + giới thiệu sẽ phân tích lợi/hại.",
      body1: "Các lợi ích (advantages) + giải thích + ví dụ.",
      body2: "Các bất lợi (disadvantages) + giải thích + ví dụ.",
      conclusion: "Đánh giá lợi ích có vượt trội hơn bất lợi không.",
    },
    "problem-solution": {
      intro: "Paraphrase đề bài + giới thiệu vấn đề sẽ được phân tích.",
      body1: "Nêu các vấn đề (problems) + nguyên nhân + hậu quả.",
      body2: "Đề xuất giải pháp (solutions) + cách thực hiện.",
      conclusion: "Tóm tắt vấn đề và giải pháp, nhấn mạnh tính khả thi.",
    },
    "causes, problems and solutions": {
      intro: "Paraphrase đề bài + giới thiệu vấn đề sẽ được phân tích.",
      body1: "Nêu các vấn đề (problems) + nguyên nhân + hậu quả.",
      body2: "Đề xuất giải pháp (solutions) + cách thực hiện.",
      conclusion: "Tóm tắt vấn đề và giải pháp, nhấn mạnh tính khả thi.",
    },
    "two-part question": {
      intro: "Paraphrase đề bài + giới thiệu hai câu hỏi sẽ được trả lời.",
      body1: "Trả lời câu hỏi thứ nhất + lý do + ví dụ.",
      body2: "Trả lời câu hỏi thứ hai + lý do + ví dụ.",
      conclusion: "Tóm tắt câu trả lời cho cả hai câu hỏi.",
    },
    "positive or negative development": {
      intro: "Paraphrase đề bài + nêu rõ đây là xu hướng tích cực hay tiêu cực.",
      body1: "Lý do chính cho quan điểm của bạn + ví dụ cụ thể.",
      body2: "Lý do phụ hoặc phân tích thêm khía cạnh khác + ví dụ.",
      conclusion: "Khẳng định lại quan điểm và tóm tắt lý do.",
    },
  };

  const guide = guideByType[questionType] ?? guideByType.opinion;

  return (
    <div className="space-y-4 text-sm">
      <GuideSection title="1. Giới thiệu">
        <p>{guide.intro}</p>
      </GuideSection>

      <GuideSection title="2. Body 1">
        <p>{guide.body1}</p>
      </GuideSection>

      <GuideSection title="3. Body 2">
        <p>{guide.body2}</p>
      </GuideSection>

      <GuideSection title="4. Kết luận">
        <p>{guide.conclusion}</p>
      </GuideSection>
    </div>
  );
}
