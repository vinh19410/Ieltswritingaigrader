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
  if (!paragraphs) return null;

  return (
    <div className="space-y-3">
      {paragraphs.map((paragraph, paragraphIndex) => {
        const segments = createCollocationHighlightSegments(paragraph, collocations);

        return (
          <p key={paragraphIndex} className="text-sm leading-relaxed whitespace-pre-line">
            {segments.map((segment, segmentIndex) =>
              segment.kind === "highlight" ? (
                <mark
                  key={segmentIndex}
                  className="bg-yellow-100 dark:bg-yellow-900/40 text-inherit rounded-sm font-medium px-0.5"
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
  );
}
