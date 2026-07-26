import { Fragment, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Card, CardContent } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginatedResponse, SubmissionListItem } from "@writebuddy/contracts";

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

function defaultRenderItemLink(item: SubmissionListItem, content: ReactNode): ReactNode {
  return (
    <Link to="/submissions/$submissionId" params={{ submissionId: item.id }} className="block">
      {content}
    </Link>
  );
}

function getBandColor(band: number) {
  if (band >= 8) return "bg-green-500";
  if (band >= 7) return "bg-blue-500";
  if (band >= 6) return "bg-yellow-500";
  if (band >= 5) return "bg-orange-500";
  return "bg-red-500";
}

export function SubmissionHistoryList({
  data,
  onPageChange,
  renderItemLink = defaultRenderItemLink,
}: SubmissionHistoryListProps) {
  const { t } = useTranslation('common');
  const { items, page, totalPages } = data;

  return (
    <div className="space-y-4">
      {items.map((item) => (
        <Fragment key={item.id}>
          {renderItemLink(
            item,
            <Card className="transition-colors hover:bg-muted/50">
              <CardContent className="flex items-center justify-between p-4">
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-medium truncate">{item.questionSnippet}</p>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs capitalize">
                      {item.task === "task1" ? "Task 1" : "Task 2"}
                    </Badge>
                    <Badge variant="outline" className="text-xs capitalize">
                      {item.type}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {item.wordCount} words
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(item.submittedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 ml-4">
                  <div className="text-right">
                    <div className="flex items-center gap-1.5">
                      <div className={`w-2 h-2 rounded-full ${getBandColor(item.overallBand)}`} />
                      <span className="text-lg font-bold">{item.overallBand}</span>
                    </div>
                    <div className="flex gap-1 text-xs text-muted-foreground">
                      <span>TR:{item.taskResponse}</span>
                      <span>CC:{item.coherenceCohesion}</span>
                      <span>LR:{item.lexicalResource}</span>
                      <span>GR:{item.grammaticalRange}</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>,
          )}
        </Fragment>
      ))}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-4 w-4" />
            {t('pagination.previous')}
          </Button>
          <span className="text-sm text-muted-foreground">
            {t('pagination.page', { current: page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
          >
            {t('pagination.next')}
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
