import { useQuery } from "@tanstack/react-query";
import {
  hasCompleteImprovedEssayCollocationMatch,
  prepareImprovedEssayCollocationsForRewrite,
  type ImprovedEssayCollocation,
} from "@writebuddy/contracts";
import { generateFullEssayRewrite } from "../api-client";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { createCollocationHighlightSegments } from "./grading-collocation-highlight-segments";
import { cn } from "./ui/utils";

interface GradingFullEssayRewriteSectionProps {
  submissionId?: string;
  /** Pre-cached rewrite from saved submission replay */
  fullEssayRewrite?: string;
  /** Pre-cached collocations from saved submission replay */
  improvedEssayCollocations?: ImprovedEssayCollocation[];
}

const REWRITE_CRITERION_COLORS: Record<string, string> = {
  taskResponse: "border-l-blue-400",
  coherenceCohesion: "border-l-purple-400",
  lexicalResource: "border-l-amber-400",
  grammaticalRange: "border-l-red-400",
};

const REWRITE_CRITERION_LABELS: Record<string, string> = {
  taskResponse: "Task Response",
  coherenceCohesion: "Coherence & Cohesion",
  lexicalResource: "Lexical Resource",
  grammaticalRange: "Grammatical Range",
};

function UpgradedBandsGrid({
  upgradedBands,
  wordCount,
}: {
  upgradedBands: { taskResponse: number; coherenceCohesion: number; lexicalResource: number; grammaticalRange: number };
  wordCount?: number;
}) {
  const entries = Object.entries(upgradedBands) as [string, number][];
  return (
    <div className="rounded-md border bg-muted/20 p-3 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {entries.map(([key, band]) => (
          <div
            key={key}
            className={cn(
              "flex items-center justify-between gap-2 rounded-md bg-background px-3 py-2 border-l-4",
              REWRITE_CRITERION_COLORS[key] ?? "border-l-gray-400"
            )}
          >
            <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
              {REWRITE_CRITERION_LABELS[key] ?? key}
            </span>
            <span className="shrink-0 text-sm font-bold tabular-nums">
              {band.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
      {wordCount && (
        <p className="text-xs text-muted-foreground text-right">
          {wordCount} words
        </p>
      )}
    </div>
  );
}

export function GradingFullEssayRewriteSection({
  submissionId,
  fullEssayRewrite: cachedRewrite,
  improvedEssayCollocations: cachedCollocations,
}: GradingFullEssayRewriteSectionProps) {
  // Note: GradingResult still stores improvedEssayCollocations as the cache key name;
  // the API now returns topicCollocations but we normalise at query time below.
  const hasCachedData = Boolean(
    cachedRewrite &&
    cachedCollocations &&
    hasCompleteImprovedEssayCollocationMatch(cachedRewrite, cachedCollocations),
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["grading-rewrite", submissionId],
    queryFn: () => {
      if (!submissionId) throw new Error("submissionId required");
      return generateFullEssayRewrite(submissionId);
    },
    enabled: Boolean(submissionId) && !hasCachedData,
    retry: false,
    staleTime: Infinity,
  });

  if (!submissionId) return null;

  // Use cached data only when both rewrite and collocations come from the same source
  const fullEssayRewrite = hasCachedData ? cachedRewrite : data?.fullEssayRewrite;
  const collocations = hasCachedData
    ? prepareImprovedEssayCollocationsForRewrite(cachedRewrite!, cachedCollocations!).collocations
    : (data?.topicCollocations ?? []);
  const upgradedBands = hasCachedData ? undefined : data?.upgradedBands;
  const wordCount = hasCachedData ? undefined : data?.wordCount;

  return (
    <section className="space-y-3 xl:col-span-2">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Bài viết cải thiện</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading && (
            <p className="text-sm text-muted-foreground">Đang tạo bài viết cải thiện...</p>
          )}

          {isError && (
            <div className="space-y-2">
              <p className="text-sm text-destructive">Không thể tạo bài viết cải thiện. Vui lòng thử lại.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
                Thử lại
              </Button>
            </div>
          )}

          {fullEssayRewrite && (
            <>
              {upgradedBands && (
                <UpgradedBandsGrid upgradedBands={upgradedBands} wordCount={wordCount} />
              )}
              <HighlightedRewrite
                fullEssayRewrite={fullEssayRewrite}
                collocations={collocations}
              />
            </>
          )}

          {collocations.length > 0 && (
            <CollocationList collocations={collocations} />
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function HighlightedRewrite({
  fullEssayRewrite,
  collocations,
}: {
  fullEssayRewrite: string;
  collocations: ImprovedEssayCollocation[];
}) {
  const segments = createCollocationHighlightSegments(fullEssayRewrite, collocations);

  return (
    <p className="text-sm leading-relaxed whitespace-pre-line">
      {segments.map((seg, i) =>
        seg.kind === "highlight" ? (
          <mark
            key={i}
            className="bg-yellow-100 dark:bg-yellow-900/40 text-inherit rounded-sm font-medium px-0.5"
            title={seg.phrase}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </p>
  );
}

function CollocationList({ collocations }: { collocations: ImprovedEssayCollocation[] }) {
  return (
    <div className="border-t pt-4">
      <p className="text-sm font-medium mb-3">Từ vựng theo chủ đề</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {collocations.map((col, i) => (
          <div key={i} className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
            <span className="font-medium">{col.phrase}</span>
            <span className="ml-2 text-muted-foreground text-xs">{col.phonetic}</span>
            <p className="mt-0.5 text-muted-foreground">{col.meaningVi}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
