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
  const paragraphs = splitImprovedEssayParagraphs(fullEssayRewrite);
  // RT9: bail out before any wrapper chrome (header/border/padding) is created — otherwise an
  // empty light panel would appear when the essay isn't exactly 4 paragraphs.
  if (!paragraphs) return null;

  return (
    <div className="space-y-4 rounded-xl border bg-background p-4 sm:p-6">
      <h3 className="border-b pb-2 text-base font-semibold text-foreground">Bài viết hoàn thiện</h3>
      <div className="space-y-4">
        {paragraphs.map((paragraph, paragraphIndex) => {
          const segments = createCollocationHighlightSegments(paragraph, collocations);

          return (
            <p key={paragraphIndex} className="whitespace-pre-line text-sm leading-relaxed sm:text-base">
              {segments.map((segment, segmentIndex) =>
                segment.kind === "highlight" ? (
                  <mark
                    key={segmentIndex}
                    className="rounded-sm bg-yellow-100 px-0.5 font-medium text-inherit dark:bg-yellow-900/40"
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
