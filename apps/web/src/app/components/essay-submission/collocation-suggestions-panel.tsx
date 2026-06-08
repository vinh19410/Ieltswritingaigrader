import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "../ui/badge";
import { ScrollArea } from "../ui/scroll-area";
import { collocationSuggestionsQueryOptions } from "../../server-state-query-options";
import type { WritingQuestion } from "../writing-questions";
import type { CollocationGroup } from "@writebuddy/contracts";

interface CollocationSuggestionsPanelProps {
  question: WritingQuestion | null;
}

// Static fallback groups when no question is selected or API fails
const TASK2_FALLBACK: CollocationGroup[] = [
  { category: "Nêu quan điểm", items: ["in my opinion", "it is widely believed", "many people argue that", "from my perspective", "it can be argued that"] },
  { category: "Đưa ra lý do", items: ["one of the main reasons", "this is due to the fact", "as a result of", "owing to this", "a contributing factor is"] },
  { category: "Ví dụ minh họa", items: ["for instance", "a clear example of this", "this is evident in", "to illustrate this point", "take for example"] },
  { category: "Nhượng bộ / Phản biện", items: ["although it is true that", "while some people believe", "despite this", "on the other hand", "admittedly"] },
  { category: "Kết luận", items: ["in conclusion", "to sum up", "overall it is clear that", "in light of the above", "taking everything into account"] },
];

const TASK1_FALLBACK: CollocationGroup[] = [
  { category: "Mô tả xu hướng", items: ["rose sharply", "declined gradually", "remained relatively stable", "experienced a significant increase", "fluctuated considerably"] },
  { category: "So sánh", items: ["in contrast to", "compared with", "while the figure for", "significantly higher than", "by contrast"] },
  { category: "Nêu đặc điểm nổi bật", items: ["the most notable feature", "it is clear that", "a striking trend", "the dominant pattern", "particularly noteworthy"] },
  { category: "Số liệu", items: ["at approximately", "reaching a peak of", "accounting for", "a figure of roughly", "just over half"] },
  { category: "Liên kết câu", items: ["furthermore", "in addition to this", "similarly", "by the end of the period", "over the same period"] },
];

export function CollocationSuggestionsPanel({ question }: CollocationSuggestionsPanelProps) {
  const query = useQuery(collocationSuggestionsQueryOptions(question?.id));

  if (!question) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-sm text-muted-foreground text-center">
          Chọn đề bài để xem gợi ý collocations
        </p>
      </div>
    );
  }

  const isTask1 = question.task === "task1";
  const fallback = isTask1 ? TASK1_FALLBACK : TASK2_FALLBACK;

  if (query.isLoading) {
    return <CollocationSkeleton />;
  }

  const groups = query.data?.groups ?? (query.isError ? fallback : fallback);

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        {query.data && !query.isError && (
          <span className="inline-block rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700 dark:bg-green-900/30 dark:text-green-300">
            Theo đề bài
          </span>
        )}
        {query.isError && (
          <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            Gợi ý chung
          </span>
        )}
        {groups.map((group, i) => (
          <CollocationGroupSection key={i} group={group} />
        ))}
      </div>
    </ScrollArea>
  );
}

function CollocationGroupSection({ group }: { group: CollocationGroup }) {
  const handleCopy = (item: string) => {
    navigator.clipboard.writeText(item).then(() => toast("Đã copy!"));
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{group.category}</p>
      <div className="flex flex-wrap gap-1.5">
        {group.items.map((item, j) => (
          <Badge
            key={j}
            variant="secondary"
            className="cursor-pointer text-xs hover:bg-primary hover:text-primary-foreground transition-colors"
            onClick={() => handleCopy(item)}
          >
            {item}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function CollocationSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <p className="text-xs text-muted-foreground animate-pulse">Đang tải collocations...</p>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} className="h-6 w-20 animate-pulse rounded-full bg-muted" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
