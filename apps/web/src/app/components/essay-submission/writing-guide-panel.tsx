import { useState, useEffect, useRef } from "react";
import type { WritingQuestion } from "../writing-questions";
import type { WritingGuideResponse, WritingGuideSection } from "@ielts-writing-ai-grader/contracts";
import { fetchWritingGuide } from "../../api-client";
import { ScrollArea } from "../ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../ui/dialog";

interface WritingGuidePanelProps {
  question: WritingQuestion | null;
}

export function WritingGuidePanel({ question }: WritingGuidePanelProps) {
  const [imageZoomed, setImageZoomed] = useState(false);
  const [guide, setGuide] = useState<WritingGuideResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const cacheRef = useRef<Map<string, WritingGuideResponse>>(new Map());

  useEffect(() => {
    if (!question) {
      setGuide(null);
      setError(false);
      return;
    }

    const cached = cacheRef.current.get(question.id);
    if (cached) {
      setGuide(cached);
      setError(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(false);
    setGuide(null);

    fetchWritingGuide(question.id)
      .then((data) => {
        if (cancelled) return;
        cacheRef.current.set(question.id, data);
        setGuide(data);
      })
      .catch(() => {
        if (cancelled) return;
        setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [question?.id]);

  if (!question) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-sm text-muted-foreground text-center">
          Chọn một đề bài để xem hướng dẫn viết bài
        </p>
      </div>
    );
  }

  const isTask1 = question.task === "task1";

  return (
    <ScrollArea className="h-full">
      <div className="space-y-5 p-4">
        {/* Question prompt */}
        <div className="max-h-[15rem] overflow-y-auto rounded-md border bg-muted/30 p-3">
          <p className="text-sm italic leading-relaxed">{question.prompt}</p>
        </div>

        {/* Question image if available — click to zoom */}
        {question.imageUrl && (
          <>
            <button
              type="button"
              onClick={() => setImageZoomed(true)}
              className="group relative w-full cursor-zoom-in overflow-hidden rounded-md border"
            >
              <img
                src={question.imageUrl}
                alt={question.title}
                className="w-full object-contain transition group-hover:opacity-90"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/20 group-hover:opacity-100">
                <span className="rounded-full bg-black/60 px-3 py-1 text-xs font-medium">
                  Phóng to
                </span>
              </span>
            </button>

            <Dialog open={imageZoomed} onOpenChange={setImageZoomed}>
              <DialogContent className="max-w-4xl p-2">
                <DialogTitle className="sr-only">{question.title}</DialogTitle>
                <img
                  src={question.imageUrl}
                  alt={question.title}
                  className="w-full rounded object-contain"
                />
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* Writing guide */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">
              Hướng dẫn viết bài
            </h3>
            {guide && !error && (
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700 dark:bg-green-900/30 dark:text-green-300">
                Theo đề bài
              </span>
            )}
            {error && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Hướng dẫn chung
              </span>
            )}
          </div>

          {loading ? (
            <GuideSkeleton />
          ) : guide && !error ? (
            <AIGuide sections={guide.sections} />
          ) : isTask1 ? (
            <Task1Guide questionType={question.type} />
          ) : (
            <Task2Guide questionType={question.type} />
          )}
        </div>
      </div>
    </ScrollArea>
  );
}

function GuideSkeleton() {
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground animate-pulse">
        Đang tạo hướng dẫn...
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

function AIGuide({ sections }: { sections: WritingGuideSection[] }) {
  const colors = ["text-emerald-600", "text-blue-600", "text-orange-600", "text-purple-600"];

  return (
    <div className="space-y-4 text-sm">
      {sections.map((section, i) => (
        <GuideSection key={i} title={section.title} color={colors[i % colors.length]}>
          {section.content && (
            <p className="text-muted-foreground mb-2">{section.content}</p>
          )}
          {section.items && section.items.length > 0 && (
            <ul className="space-y-1.5">
              {section.items.map((item, j) => (
                <li key={j} className="text-muted-foreground">
                  <span className="font-medium text-foreground">{item.label}</span>{" "}
                  {item.text}
                </li>
              ))}
            </ul>
          )}
          {!section.items && !section.content && null}
        </GuideSection>
      ))}
    </div>
  );
}

function Task1Guide({ questionType }: { questionType: string }) {
  return (
    <div className="space-y-4 text-sm">
      <GuideSection title="1. Giới thiệu (Introduction)" color="text-emerald-600">
        <p>Paraphrase lại đề bài, nêu tổng quan về dữ liệu được trình bày.</p>
      </GuideSection>

      <GuideSection title="2. Tổng quan (Overview)" color="text-blue-600">
        <p>Nêu 2-3 xu hướng/đặc điểm nổi bật nhất của dữ liệu.</p>
        <p className="mt-1 text-muted-foreground">
          Đây là phần quan trọng nhất — thiếu Overview sẽ bị trừ điểm nặng.
        </p>
      </GuideSection>

      <GuideSection title="3. Chi tiết Body 1" color="text-orange-600">
        <p>Mô tả chi tiết nhóm dữ liệu thứ nhất với số liệu cụ thể.</p>
      </GuideSection>

      <GuideSection title="4. Chi tiết Body 2" color="text-orange-600">
        <p>Mô tả chi tiết nhóm dữ liệu thứ hai, so sánh nếu phù hợp.</p>
      </GuideSection>

      {questionType && (
        <div className="rounded-md bg-blue-50 p-3 dark:bg-blue-950/30">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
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
      <GuideSection title="1. Introduction" color="text-emerald-600">
        <p>{guide.intro}</p>
      </GuideSection>

      <GuideSection title="2. Body 1" color="text-blue-600">
        <p>{guide.body1}</p>
      </GuideSection>

      <GuideSection title="3. Body 2" color="text-orange-600">
        <p>{guide.body2}</p>
      </GuideSection>

      <GuideSection title="4. Conclusion" color="text-purple-600">
        <p>{guide.conclusion}</p>
      </GuideSection>
    </div>
  );
}

function GuideSection({
  title,
  color,
  children,
}: {
  title: string;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <h4 className={`font-medium ${color}`}>{title}</h4>
      <div className="text-muted-foreground pl-2 border-l-2 border-muted">
        {children}
      </div>
    </div>
  );
}
