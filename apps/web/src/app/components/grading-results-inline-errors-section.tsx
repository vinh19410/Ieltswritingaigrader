import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { LocateFixed, XCircle } from "lucide-react";
import type { EssayAnnotationItem } from "./essay-annotation-view";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function InlineErrorsSection({
  items,
  onSelect,
}: {
  items: EssayAnnotationItem[];
  onSelect: (item: EssayAnnotationItem) => void;
}) {
  const { t } = useTranslation("common");
  const groupedItems = useMemo(() => {
    const groups = new Map<string, EssayAnnotationItem[]>();
    for (const item of items) {
      groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
    }
    return Array.from(groups.entries());
  }, [items]);

  if (items.length === 0) return null;

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{t("grading.inlineErrors")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {groupedItems.map(([category, categoryItems]) => (
          <div key={category} className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium">{category}</h3>
              <Badge variant="secondary">{t("grading.instances", { count: categoryItems.length })}</Badge>
            </div>
            <div className="space-y-2">
              {categoryItems.map((item) => (
                <InlineErrorItem key={item.id} item={item} onSelect={onSelect} />
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function InlineErrorItem({
  item,
  onSelect,
}: {
  item: EssayAnnotationItem;
  onSelect: (item: EssayAnnotationItem) => void;
}) {
  const { t } = useTranslation("common");
  const content = (
    <div className="flex gap-3">
      {item.matched ? (
        <LocateFixed className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="break-words text-sm font-medium text-destructive line-through">{item.text}</p>
          {!item.matched && <Badge variant="outline">{t("grading.notFoundInEssay")}</Badge>}
        </div>
        <p className="break-words text-sm font-medium text-green-700 dark:text-green-400">
          {t("grading.correction")}: {item.correction}
        </p>
        {item.explanation && (
          <p className="break-words text-xs leading-relaxed text-muted-foreground">{item.explanation}</p>
        )}
      </div>
    </div>
  );

  if (!item.matched) {
    return (
      <div className="rounded-lg border bg-muted/30 p-3 opacity-75" aria-disabled="true">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-controls={item.id}
      className="w-full rounded-lg border bg-background p-3 text-left transition hover:border-primary/60 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => onSelect(item)}
    >
      {content}
    </button>
  );
}
