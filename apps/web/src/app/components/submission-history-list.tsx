import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getTaskLabel, getTypeLabel } from "@writebuddy/contracts";
import type { PaginatedResponse, SubmissionListItem } from "@writebuddy/contracts";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

/**
 * Wraps `content` in a navigable link for one history row. Defaults to the
 * student `/submissions/$submissionId` route; callers (e.g. admin) pass their
 * own `to`/`params` literal so TanStack Router keeps full type-checking.
 */
export type SubmissionHistoryItemLinkRenderer = (item: SubmissionListItem, content: ReactNode) => ReactNode;

interface SubmissionHistoryListProps {
  data: PaginatedResponse<SubmissionListItem>;
  onPageChange: (page: number) => void;
  renderItemLink?: SubmissionHistoryItemLinkRenderer;
}

const CRITERION_BANDS = [
  { key: "taskResponse", short: "TR", variant: "tr" },
  { key: "coherenceCohesion", short: "CC", variant: "cc" },
  { key: "lexicalResource", short: "LR", variant: "lr" },
  { key: "grammaticalRange", short: "GRA", variant: "gra" },
] as const;

function defaultRenderItemLink(item: SubmissionListItem, content: ReactNode): ReactNode {
  return (
    <Link
      to="/submissions/$submissionId"
      params={{ submissionId: item.id }}
      className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {content}
    </Link>
  );
}

function SubmissionHistoryRow({ item }: { item: SubmissionListItem }) {
  const { t, i18n } = useTranslation(["progress", "tracking"]);
  const submittedOn = new Date(item.submittedAt).toLocaleDateString(
    i18n.language.startsWith("en") ? "en-US" : "vi-VN",
    { day: "numeric", month: "short", year: "numeric" },
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs transition-colors hover:border-border-strong hover:bg-muted/50 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
      <div className="min-w-0 space-y-2">
        <p lang="en" className="truncate text-sm leading-5.5 font-semibold">
          {item.questionSnippet}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
          <Badge variant="brand">{getTaskLabel(item.task)}</Badge>
          <Badge variant="outline">{getTypeLabel(item.type)}</Badge>
          <time dateTime={item.submittedAt}>{submittedOn}</time>
          <span className="tabular-nums">{t("history.words", { count: item.wordCount })}</span>
        </div>
      </div>
      <p className="min-w-11 text-right text-[1.375rem] leading-7 font-extrabold tabular-nums lg:order-last">
        <span className="sr-only">{t("history.overall")} </span>
        {item.overallBand.toFixed(1)}
      </p>
      <div className="col-span-2 flex flex-wrap gap-1.5 lg:col-span-1">
        {CRITERION_BANDS.map(({ key, short, variant }) => (
          <Badge key={key} variant={variant} className="tabular-nums">
            <span className="sr-only">{t(`tracking:criteria.${key}`)}</span>
            <span aria-hidden="true">{short}</span> {item[key].toFixed(1)}
          </Badge>
        ))}
      </div>
    </div>
  );
}

/** The rows on their own, for places that show a few essays without pages. */
export function SubmissionHistoryRows({
  items,
  renderItemLink = defaultRenderItemLink,
}: {
  items: SubmissionListItem[];
  renderItemLink?: SubmissionHistoryItemLinkRenderer;
}) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.id}>{renderItemLink(item, <SubmissionHistoryRow item={item} />)}</li>
      ))}
    </ul>
  );
}

export function SubmissionHistoryList({ data, onPageChange, renderItemLink }: SubmissionHistoryListProps) {
  const { t } = useTranslation("common");
  const { items, page, totalPages } = data;

  return (
    <div className="space-y-4">
      <SubmissionHistoryRows items={items} renderItemLink={renderItemLink} />

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
          >
            <ChevronLeft aria-hidden="true" />
            {t("pagination.previous")}
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            {t("pagination.page", { current: page, total: totalPages })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
          >
            {t("pagination.next")}
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
