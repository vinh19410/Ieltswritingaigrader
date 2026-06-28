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

const collocationGroup = (
  category: string,
  items: Array<[phrase: string, meaning: string]>,
): CollocationGroup => ({
  category,
  items: items.map(([phrase, meaning]) => ({ phrase, meaning })),
});

// Static fallback groups when no question is selected or API fails
const TASK2_FALLBACK: CollocationGroup[] = [
  collocationGroup("Nêu quan điểm", [
    ["in my opinion", "theo tôi"],
    ["it is widely believed", "nhiều người tin"],
    ["many people argue that", "nhiều người cho rằng"],
    ["from my perspective", "theo góc nhìn tôi"],
    ["it can be argued that", "có thể lập luận"],
  ]),
  collocationGroup("Đưa ra lý do", [
    ["one of the main reasons", "một lý do chính"],
    ["this is due to the fact", "điều này do"],
    ["as a result of", "là kết quả của"],
    ["owing to this", "vì điều này"],
    ["a contributing factor is", "yếu tố góp phần"],
  ]),
  collocationGroup("Ví dụ minh họa", [
    ["for instance", "ví dụ"],
    ["a clear example of this", "ví dụ rõ ràng"],
    ["this is evident in", "thấy rõ ở"],
    ["to illustrate this point", "để minh họa"],
    ["take for example", "lấy ví dụ"],
  ]),
  collocationGroup("Nhượng bộ / Phản biện", [
    ["although it is true that", "dù đúng là"],
    ["while some people believe", "trong khi vài người tin"],
    ["despite this", "mặc dù vậy"],
    ["on the other hand", "mặt khác"],
    ["admittedly", "phải thừa nhận"],
  ]),
  collocationGroup("Kết luận", [
    ["in conclusion", "kết luận"],
    ["to sum up", "tóm lại"],
    ["overall it is clear that", "nhìn chung rõ là"],
    ["in light of the above", "xét các ý trên"],
    ["taking everything into account", "xét mọi yếu tố"],
  ]),
];

const TASK1_FALLBACK: CollocationGroup[] = [
  collocationGroup("Mô tả xu hướng", [
    ["rose sharply", "tăng mạnh"],
    ["declined gradually", "giảm dần"],
    ["remained relatively stable", "khá ổn định"],
    ["experienced a significant increase", "tăng đáng kể"],
    ["fluctuated considerably", "dao động đáng kể"],
  ]),
  collocationGroup("So sánh", [
    ["in contrast to", "trái ngược với"],
    ["compared with", "so với"],
    ["while the figure for", "trong khi số liệu"],
    ["significantly higher than", "cao hơn đáng kể"],
    ["by contrast", "ngược lại"],
  ]),
  collocationGroup("Nêu đặc điểm nổi bật", [
    ["the most notable feature", "đặc điểm nổi bật nhất"],
    ["it is clear that", "rõ ràng là"],
    ["a striking trend", "xu hướng nổi bật"],
    ["the dominant pattern", "mẫu hình chủ đạo"],
    ["particularly noteworthy", "đặc biệt đáng chú ý"],
  ]),
  collocationGroup("Số liệu", [
    ["at approximately", "xấp xỉ"],
    ["reaching a peak of", "đạt đỉnh ở"],
    ["accounting for", "chiếm"],
    ["a figure of roughly", "con số khoảng"],
    ["just over half", "hơn một nửa"],
  ]),
  collocationGroup("Liên kết câu", [
    ["furthermore", "hơn nữa"],
    ["in addition to this", "ngoài điều này"],
    ["similarly", "tương tự"],
    ["by the end of the period", "cuối giai đoạn"],
    ["over the same period", "trong cùng giai đoạn"],
  ]),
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

  const queryGroups = query.data?.groups;
  const hasQuestionSpecificGroups = hasRenderableCollocationGroups(queryGroups);
  const groups = hasQuestionSpecificGroups ? queryGroups : fallback;

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        {hasQuestionSpecificGroups && (
          <span className="inline-block rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700 dark:bg-green-900/30 dark:text-green-300">
            Theo đề bài
          </span>
        )}
        {(query.isError || (query.data && !hasQuestionSpecificGroups)) && (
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
  const handleCopy = (phrase: string) => {
    navigator.clipboard
      .writeText(phrase)
      .then(() => toast("Đã copy!"))
      .catch(() => toast.error("Không thể copy"));
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{group.category}</p>
      <div className="flex flex-wrap gap-1.5">
        {group.items.map((item, j) => (
          <Badge
            key={j}
            asChild
            variant="secondary"
            className="w-auto max-w-full min-w-0 shrink cursor-pointer flex-col items-start justify-start gap-0.5 overflow-visible whitespace-normal break-words py-1 text-left text-xs leading-tight [overflow-wrap:anywhere] hover:bg-primary hover:text-primary-foreground transition-colors"
          >
            <button type="button" onClick={() => handleCopy(item.phrase)}>
              <span>{item.phrase}</span>
              <span className="text-[10px] font-normal opacity-70">{item.meaning}</span>
            </button>
          </Badge>
        ))}
      </div>
    </div>
  );
}

function hasRenderableCollocationGroups(groups: unknown): groups is CollocationGroup[] {
  return Boolean(
    Array.isArray(groups) &&
      groups.length &&
      groups.every((group) =>
        Boolean(
          isRecord(group) &&
            typeof group.category === "string" &&
            group.category.trim().length > 0 &&
            Array.isArray(group.items) &&
            group.items.length > 0 &&
            group.items.every(
              (item) =>
                isRecord(item) &&
                typeof item.phrase === "string" &&
                item.phrase.trim().length > 0 &&
                typeof item.meaning === "string" &&
                item.meaning.trim().length > 0,
            ),
        ),
      ),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
