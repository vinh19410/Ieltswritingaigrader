import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "../ui/badge";
import { ScrollArea } from "../ui/scroll-area";
import { collocationSuggestionsQueryOptions } from "../../server-state-query-options";
import { CollocationGroupsView } from "./collocation-groups-view";
import type { WritingQuestion } from "../writing-questions";
import type { CollocationGroup } from "@writebuddy/contracts";

interface CollocationSuggestionsPanelProps {
  question: WritingQuestion | null;
}

export function CollocationSuggestionsPanel({ question }: CollocationSuggestionsPanelProps) {
  const { t } = useTranslation("studio");
  const query = useQuery(collocationSuggestionsQueryOptions(question?.id));

  if (!question) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-sm text-muted-foreground text-center">
          {t("collocations.noQuestion")}
        </p>
      </div>
    );
  }

  if (query.isLoading) {
    return <CollocationSkeleton />;
  }

  const queryGroups = query.data?.groups;
  const hasQuestionSpecificGroups = hasRenderableCollocationGroups(queryGroups);
  const groups = hasQuestionSpecificGroups
    ? queryGroups
    : (t(`collocations.fallback.${question.task === "task1" ? "task1" : "task2"}`, {
        returnObjects: true,
      }) as CollocationGroup[]);

  return (
    <ScrollArea className="h-full">
      <div className="space-y-4 p-4">
        {hasQuestionSpecificGroups && <Badge variant="success">{t("collocations.forQuestion")}</Badge>}
        {(query.isError || (query.data && !hasQuestionSpecificGroups)) && (
          <Badge variant="secondary">{t("collocations.general")}</Badge>
        )}
        <p className="text-xs text-muted-foreground">{t("collocations.copyHint")}</p>
        <CollocationGroupsView groups={groups} />
      </div>
    </ScrollArea>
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
  const { t } = useTranslation("studio");
  return (
    <div className="space-y-4 p-4">
      <p className="text-xs text-muted-foreground">{t("collocations.loading")}</p>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          {Array.from({ length: 3 }).map((_, j) => (
            <div key={j} className="h-9 w-full animate-pulse rounded-md bg-muted" />
          ))}
        </div>
      ))}
    </div>
  );
}
