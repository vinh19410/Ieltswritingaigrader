import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { AdminWritingQuestionCreate, AdminWritingQuestionResponse, AdminWritingQuestionUpdate } from "@writebuddy/contracts";
import { describeAdminQuestionMutationError, useAdminQuestionMutations } from "../hooks/use-admin-question-mutations";
import { useAdminCrawl } from "../hooks/use-admin-crawl";
import { adminQuestionsQueryOptions } from "../server-state-query-options";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";
import { Badge } from "./ui/badge";
import { AdminQuestionFormDialog } from "./admin-question-form-dialog";
import {
  AdminQuestionsBulkBar,
  AdminQuestionsToolbar,
  type AdminQuestionStatusFilter,
  type AdminQuestionTaskFilter,
} from "./admin-questions-toolbar";
import { AdminQuestionsTable } from "./admin-questions-table";

function formatWhenVi(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("vi-VN");
}

export function AdminQuestionsList() {
  const [page, setPage] = useState(1);
  const [taskFilter, setTaskFilter] = useState<AdminQuestionTaskFilter>("all");
  const [statusFilter, setStatusFilter] = useState<AdminQuestionStatusFilter>("all");
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<AdminWritingQuestionResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const limit = 20;

  const listQuery = useQuery(
    adminQuestionsQueryOptions({
      page,
      limit,
      task: taskFilter === "all" ? undefined : taskFilter,
      status: statusFilter === "all" ? undefined : statusFilter,
      search: search || undefined,
    }),
  );

  const {
    createMutation,
    updateMutation,
    statusMutation,
    archiveMutation,
    bulkMutation,
    removeWatermarkMutation,
    uploadImageMutation,
    invalidateList,
  } = useAdminQuestionMutations({ onBulkStatusSuccess: () => setSelectedIds(new Set()) });

  const { status: crawlStatus, triggerMutation: crawlMutation } = useAdminCrawl();
  const isCrawlRunning = Boolean(crawlStatus?.running);
  const lastRun = crawlStatus?.lastRun ?? null;

  const data = listQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / limit)) : 0;
  const items = data?.items ?? [];

  function resetToFirstPage() {
    setPage(1);
    setSelectedIds(new Set());
  }

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function openCreateDialog() {
    setEditingQuestion(null);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEditDialog(question: AdminWritingQuestionResponse) {
    setEditingQuestion(question);
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleCreate(body: AdminWritingQuestionCreate) {
    setFormError(null);
    try {
      await createMutation.mutateAsync(body);
      toast.success("Đã tạo câu hỏi.");
      await invalidateList();
      setDialogOpen(false);
    } catch (err) {
      setFormError(describeAdminQuestionMutationError(err, "Tạo câu hỏi thất bại"));
    }
  }

  async function handleUpdate(id: string, body: AdminWritingQuestionUpdate) {
    setFormError(null);
    try {
      await updateMutation.mutateAsync({ id, body });
      toast.success("Đã lưu thay đổi.");
      await invalidateList();
      setDialogOpen(false);
    } catch (err) {
      setFormError(describeAdminQuestionMutationError(err, "Cập nhật câu hỏi thất bại"));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Questions</h2>
        <p className="text-sm text-muted-foreground">
          Quản lý câu hỏi IELTS Writing: publish/ẩn, sửa nội dung, xóa (archive).
        </p>
      </div>

      <AdminQuestionsToolbar
        taskFilter={taskFilter}
        onTaskFilterChange={(value) => {
          setTaskFilter(value);
          resetToFirstPage();
        }}
        statusFilter={statusFilter}
        onStatusFilterChange={(value) => {
          setStatusFilter(value);
          resetToFirstPage();
        }}
        searchDraft={searchDraft}
        onSearchDraftChange={setSearchDraft}
        onSearchApply={() => {
          setSearch(searchDraft.trim());
          resetToFirstPage();
        }}
        onCreateClick={openCreateDialog}
        isCrawlRunning={isCrawlRunning || crawlMutation.isPending}
        onCrawlClick={() => crawlMutation.mutate()}
      />

      {lastRun && (
        <Alert variant={lastRun.status === "failed" ? "destructive" : "default"}>
          {lastRun.status === "failed" && <AlertTriangle />}
          <AlertTitle className="flex items-center gap-2">
            Lượt quét gần nhất — {lastRun.source}
            <Badge variant={lastRun.status === "failed" ? "destructive" : "secondary"}>
              {lastRun.status === "failed" ? "failed" : "success"}
            </Badge>
          </AlertTitle>
          <AlertDescription>
            <p>
              Thêm mới: {lastRun.inserted} · Cập nhật: {lastRun.updated} · Nghi trùng (orphan candidates):{" "}
              {lastRun.orphanCandidatesCount} · Hoàn tất: {formatWhenVi(lastRun.finishedAt)}
            </p>
            {lastRun.status === "failed" && lastRun.error && <p>Lỗi: {lastRun.error}</p>}
          </AlertDescription>
        </Alert>
      )}

      <AdminQuestionsBulkBar
        selectedCount={selectedIds.size}
        isPending={bulkMutation.isPending}
        onBulkPublish={() => bulkMutation.mutate({ ids: [...selectedIds], status: "published" })}
        onBulkDraft={() => bulkMutation.mutate({ ids: [...selectedIds], status: "draft" })}
        onClearSelection={() => setSelectedIds(new Set())}
      />

      {listQuery.isLoading && <p className="text-sm text-muted-foreground">Loading questions…</p>}
      {listQuery.isError && (
        <p className="text-sm text-destructive">
          Failed to load questions. {listQuery.error instanceof Error ? listQuery.error.message : null}
        </p>
      )}

      {data && (
        <AdminQuestionsTable
          data={data}
          page={page}
          totalPages={totalPages}
          isFetching={listQuery.isFetching}
          onPrevPage={() => setPage((p) => Math.max(1, p - 1))}
          onNextPage={() => setPage((p) => p + 1)}
          selectedIds={selectedIds}
          onToggleSelected={toggleSelected}
          onToggleSelectAll={(checked) => setSelectedIds(checked ? new Set(items.map((item) => item.id)) : new Set())}
          isTogglingStatus={statusMutation.isPending}
          isArchiving={archiveMutation.isPending}
          onEdit={openEditDialog}
          onTogglePublish={(question) =>
            statusMutation.mutate({
              id: question.id,
              status: question.status === "published" ? "draft" : "published",
            })
          }
          onArchive={(question) => archiveMutation.mutate(question.id)}
        />
      )}

      <AdminQuestionFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setFormError(null);
        }}
        editingQuestion={editingQuestion}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        submitError={formError}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
        isRemovingWatermark={removeWatermarkMutation.isPending}
        onRemoveWatermark={(id) => removeWatermarkMutation.mutateAsync(id)}
        isUploadingImage={uploadImageMutation.isPending}
        onUploadImage={(params) => uploadImageMutation.mutateAsync(params)}
      />
    </div>
  );
}
