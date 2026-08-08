import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { AdminWritingQuestionUpdate, WritingQuestionStatus } from "@writebuddy/contracts";
import {
  ApiHttpError,
  archiveAdminQuestion,
  bulkSetAdminQuestionStatus,
  createAdminQuestion,
  setAdminQuestionStatus,
  updateAdminQuestion,
} from "../api-client";

/** Surfaces the API's 409 (duplicate content) response as an actionable message. */
export function describeAdminQuestionMutationError(err: unknown, fallback: string): string {
  if (err instanceof ApiHttpError && err.status === 409) {
    return "Nội dung câu hỏi này đã tồn tại (trùng lặp).";
  }
  return err instanceof Error ? err.message : fallback;
}

/**
 * All admin writing-question mutations (create/update/status/archive/bulk-status),
 * wired to invalidate the shared `["admin", "questions"]` query and toast on
 * success/failure. Create/update are left un-toasted here since the caller
 * needs to await them to close the form dialog on success.
 */
export function useAdminQuestionMutations(options: { onBulkStatusSuccess?: () => void } = {}) {
  const queryClient = useQueryClient();
  const invalidateList = () => queryClient.invalidateQueries({ queryKey: ["admin", "questions"] });

  const createMutation = useMutation({ mutationFn: createAdminQuestion });
  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: AdminWritingQuestionUpdate }) => updateAdminQuestion(id, body),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: WritingQuestionStatus }) => setAdminQuestionStatus(id, status),
    onSuccess: () => void invalidateList(),
    onError: (err) => toast.error(describeAdminQuestionMutationError(err, "Cập nhật trạng thái thất bại")),
  });

  const archiveMutation = useMutation({
    mutationFn: archiveAdminQuestion,
    onSuccess: () => {
      toast.success("Đã xóa câu hỏi.");
      void invalidateList();
    },
    onError: (err) => toast.error(describeAdminQuestionMutationError(err, "Xóa câu hỏi thất bại")),
  });

  const bulkMutation = useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: WritingQuestionStatus }) =>
      bulkSetAdminQuestionStatus(ids, status),
    onSuccess: (result) => {
      toast.success(`Đã cập nhật ${result.matchedCount} câu hỏi.`);
      void invalidateList();
      options.onBulkStatusSuccess?.();
    },
    onError: (err) => toast.error(describeAdminQuestionMutationError(err, "Cập nhật theo lô thất bại")),
  });

  return { createMutation, updateMutation, statusMutation, archiveMutation, bulkMutation, invalidateList };
}
