import type { AdminWritingQuestionResponse, AdminWritingQuestionsListResponse, WritingQuestionStatus } from "@writebuddy/contracts";
import { AdminQuestionImageThumbnail } from "./admin-question-image-thumbnail";
import { AdminQuestionRowActions } from "./admin-question-row-actions";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Checkbox } from "./ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

const STATUS_BADGE_VARIANT: Record<WritingQuestionStatus, "default" | "secondary" | "outline"> = {
  published: "default",
  draft: "secondary",
  archived: "outline",
};

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

type AdminQuestionsTableProps = {
  data: AdminWritingQuestionsListResponse;
  page: number;
  totalPages: number;
  isFetching: boolean;
  onPrevPage: () => void;
  onNextPage: () => void;
  selectedIds: Set<string>;
  onToggleSelected: (id: string, checked: boolean) => void;
  onToggleSelectAll: (checked: boolean) => void;
  isTogglingStatus: boolean;
  isArchiving: boolean;
  onTogglePublish: (question: AdminWritingQuestionResponse) => void;
  onArchive: (question: AdminWritingQuestionResponse) => void;
};

/** Paginated table of admin writing questions with row selection + per-row actions. */
export function AdminQuestionsTable({
  data,
  page,
  totalPages,
  isFetching,
  onPrevPage,
  onNextPage,
  selectedIds,
  onToggleSelected,
  onToggleSelectAll,
  isTogglingStatus,
  isArchiving,
  onTogglePublish,
  onArchive,
}: AdminQuestionsTableProps) {
  const items = data.items;
  const allSelected = items.length > 0 && items.every((item) => selectedIds.has(item.id));

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <CardTitle className="text-base">
          {data.total} total · page {page}
          {totalPages > 0 ? ` / ${totalPages}` : ""}
        </CardTitle>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1 || isFetching} onClick={onPrevPage}>
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages || isFetching}
            onClick={onNextPage}
          >
            Next
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No questions match this query.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox checked={allSelected} onCheckedChange={(v) => onToggleSelectAll(Boolean(v))} />
                </TableHead>
                <TableHead className="w-20">Ảnh</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>AI</TableHead>
                <TableHead>Task</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Attempts</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((question) => (
                <TableRow key={question.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.has(question.id)}
                      onCheckedChange={(v) => onToggleSelected(question.id, Boolean(v))}
                    />
                  </TableCell>
                  <TableCell>
                    <AdminQuestionImageThumbnail url={question.imageUrl} alt={question.title} />
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{question.title}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE_VARIANT[question.status]} className="capitalize">
                      {question.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Badge
                        variant={question.hasWritingGuide ? "default" : "outline"}
                        title="Hướng dẫn viết"
                      >
                        G{question.hasWritingGuide ? "✓" : "✗"}
                      </Badge>
                      <Badge
                        variant={question.hasCollocations ? "default" : "outline"}
                        title="Collocations"
                      >
                        C{question.hasCollocations ? "✓" : "✗"}
                      </Badge>
                      <Badge
                        variant={question.hasSampleEssay ? "default" : "outline"}
                        title="Bài mẫu"
                      >
                        E{question.hasSampleEssay ? "✓" : "✗"}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{question.task === "task1" ? "Task 1" : "Task 2"}</TableCell>
                  <TableCell className="text-sm capitalize">{question.type}</TableCell>
                  <TableCell className="text-right tabular-nums">{question.submissionCount}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{formatWhen(question.updatedAt)}</TableCell>
                  <TableCell>
                    <AdminQuestionRowActions
                      question={question}
                      isTogglingStatus={isTogglingStatus}
                      isArchiving={isArchiving}
                      onTogglePublish={() => onTogglePublish(question)}
                      onArchive={() => onArchive(question)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
