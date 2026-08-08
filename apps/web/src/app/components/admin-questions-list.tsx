import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import type { AdminWritingQuestionCreate, AdminWritingQuestionResponse, AdminWritingQuestionUpdate } from "@writebuddy/contracts";
import { describeAdminQuestionMutationError, useAdminQuestionMutations } from "../hooks/use-admin-question-mutations";
import { adminQuestionsQueryOptions } from "../server-state-query-options";
import { AdminQuestionFormDialog } from "./admin-question-form-dialog";
import {
  AdminQuestionsBulkBar,
  AdminQuestionsToolbar,
  type AdminQuestionStatusFilter,
  type AdminQuestionTaskFilter,
} from "./admin-questions-toolbar";
import { AdminQuestionsTable } from "./admin-questions-table";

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

  const { createMutation, updateMutation, statusMutation, archiveMutation, bulkMutation, invalidateList } =
    useAdminQuestionMutations({ onBulkStatusSuccess: () => setSelectedIds(new Set()) });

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
      />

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
      />
    </div>
  );
}
