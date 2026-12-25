import { useTranslation } from "react-i18next";
import {
  splitImprovedEssayParagraphs,
  type ImprovedEssayCollocation,
} from "@writebuddy/contracts";
import { createCollocationHighlightSegments } from "./grading-collocation-highlight-segments";

export function HighlightedRewrite({
  fullEssayRewrite,
  collocations,
}: {
  fullEssayRewrite: string;
  collocations: ImprovedEssayCollocation[];
}) {
  const { t } = useTranslation("results");
  const paragraphs = splitImprovedEssayParagraphs(fullEssayRewrite);
  // Bail out before any wrapper is created — otherwise an empty panel would appear when the
  // essay isn't exactly 4 paragraphs.
  if (!paragraphs) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm leading-5.5 font-semibold">
        {t("rewrite.essayTitle", { defaultValue: "Bài viết hoàn thiện" })}
      </h3>
      <div lang="en" className="space-y-4 rounded-lg bg-muted px-4 py-4 sm:px-6 sm:py-5">
        {paragraphs.map((paragraph, paragraphIndex) => {
          const segments = createCollocationHighlightSegments(paragraph, collocations);

          return (
            <p
              key={paragraphIndex}
              className="mx-auto max-w-[75ch] font-serif text-[0.96875rem] leading-[1.95] break-words whitespace-pre-line"
            >
              {segments.map((segment, segmentIndex) =>
                segment.kind === "highlight" ? (
                  <mark
                    key={segmentIndex}
                    className="rounded-sm bg-brand-soft px-0.5 font-semibold text-brand-soft-foreground"
                    title={segment.phrase}
                  >
                    {segment.text}
                  </mark>
                ) : (
                  <span key={segmentIndex}>{segment.text}</span>
                )
              )}
            </p>
          );
        })}
      </div>
    </div>
  );
}
