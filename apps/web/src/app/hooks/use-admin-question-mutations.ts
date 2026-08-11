import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { AdminWritingQuestionUpdate, WritingQuestionStatus } from "@writebuddy/contracts";
import {
  ApiHttpError,
  archiveAdminQuestion,
  bulkSetAdminQuestionStatus,
  createAdminQuestion,
  removeAdminQuestionWatermark,
  setAdminQuestionStatus,
  updateAdminQuestion,
  uploadAdminQuestionImage,
} from "../api-client";

/** Surfaces the API's 409 (duplicate content) response as an actionable message. */
export function describeAdminQuestionMutationError(err: unknown, fallback: string): string {
  if (err instanceof ApiHttpError && err.status === 409) {
    return "Nội dung câu hỏi này đã tồn tại (trùng lặp).";
  }
  return err instanceof Error ? err.message : fallback;
}

/**
 * The remove-watermark path can take up to ~3–4 minutes worst-case
 * (download + OpenAI gpt-image-2 edit + R2 upload). A client-perceived failure
 * (e.g. a proxy timing out before the server finishes) does not necessarily
 * mean the server-side update failed — surface that ambiguity in the toast
 * copy instead of implying the image is definitely unchanged.
 */
function describeRemoveWatermarkError(err: unknown): string {
  const message = err instanceof Error ? err.message : "Lỗi không xác định";
  return `Xử lý ảnh thất bại (có thể đã xử lý xong, vui lòng thử tải lại): ${message}`;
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

  const removeWatermarkMutation = useMutation({
    mutationFn: (id: string) => removeAdminQuestionWatermark(id),
    onSuccess: () => {
      toast.success(
        "Đã xóa watermark & upload lại. Vui lòng kiểm tra lại số liệu chart trước khi publish.",
      );
      void invalidateList();
    },
    // Invalidate on error too: the server may have finished the pipeline and
    // updated the doc even though the client-perceived request failed (e.g.
    // a proxy timeout on the multi-minute worst case) — a stale list cache
    // must not hide a successful server-side update.
    onError: (err) => {
      toast.error(describeRemoveWatermarkError(err));
      void invalidateList();
    },
  });

  // R2-only upload; no list invalidation (DB unchanged until form Save).
  const uploadImageMutation = useMutation({
    mutationFn: (params: { file: File; existingImageUrl?: string; questionId?: string }) =>
      uploadAdminQuestionImage(params),
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Tải ảnh lên thất bại"),
  });

  return {
    createMutation,
    updateMutation,
    statusMutation,
    archiveMutation,
    bulkMutation,
    removeWatermarkMutation,
    uploadImageMutation,
    invalidateList,
  };
}
