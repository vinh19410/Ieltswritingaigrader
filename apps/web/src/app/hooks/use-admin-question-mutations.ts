import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
  AdminCollocationsPatch,
  AdminSampleEssayPatch,
  AdminSurfaceCascade,
  AdminWritingGuidePatch,
  AdminWritingQuestionUpdate,
  WritingQuestionStatus,
} from "@writebuddy/contracts";
import {
  ApiHttpError,
  archiveAdminQuestion,
  bulkSetAdminQuestionStatus,
  createAdminQuestion,
  regenerateAdminQuestionCollocations,
  regenerateAdminQuestionSampleEssay,
  regenerateAdminQuestionWritingGuide,
  removeAdminQuestionWatermark,
  setAdminQuestionStatus,
  updateAdminQuestion,
  updateAdminQuestionCollocations,
  updateAdminQuestionSampleEssay,
  updateAdminQuestionWritingGuide,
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

type AdminQuestionSurfaceKind = "writing-guide" | "collocations" | "sample-essay";

/** Spend warning shown when a guide/collocation save leaves a published question's essay stale — the next public read lazy-regenerates it with AI. */
const SURFACE_SPEND_WARNING =
  "Đề đang published. Lưu sẽ làm bài mẫu stale — user public GET bài mẫu có thể tốn token AI.";

function toastSurfaceSpendWarning(cascade: AdminSurfaceCascade | undefined): void {
  if (cascade?.publicWillLazyRegenerate) toast.warning(SURFACE_SPEND_WARNING);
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

  /**
   * Invalidate everything caching one question: the list prefix, the singular
   * detail key `["admin", "question", id]` (independent from the plural list
   * prefix), and any `["admin", "question-surface", id, ...]` learning-content
   * caches. Callers awaiting create/update still own their toast + navigation.
   */
  const invalidateQuestion = (id: string) =>
    Promise.all([
      invalidateList(),
      queryClient.invalidateQueries({ queryKey: ["admin", "question", id] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "question-surface", id] }),
    ]);

  /**
   * Post-save invalidation for the learning-surface tabs: the saved surface,
   * the essay surface (guide/collocation saves move the essay's source anchor,
   * so its `validity` can flip to stale), the question detail (`updatedAt`
   * bumps on every surface write), and the list prefix (flags column).
   */
  const invalidateSurfaces = (id: string, kind: AdminQuestionSurfaceKind) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "question-surface", id, kind] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "question-surface", id, "sample-essay"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "question", id] }),
      invalidateList(),
    ]);

  const invalidateAllSurfaces = (id: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "question-surface", id] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "question", id] }),
      invalidateList(),
    ]);

  const createMutation = useMutation({ mutationFn: createAdminQuestion });
  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: AdminWritingQuestionUpdate }) => updateAdminQuestion(id, body),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: WritingQuestionStatus }) => setAdminQuestionStatus(id, status),
    onSuccess: (_data, variables) => void invalidateQuestion(variables.id),
    onError: (err, variables) => {
      toast.error(describeAdminQuestionMutationError(err, "Cập nhật trạng thái thất bại"));
      void invalidateQuestion(variables.id);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: archiveAdminQuestion,
    onSuccess: (_data, id) => {
      toast.success("Đã xóa câu hỏi.");
      void invalidateQuestion(id);
    },
    onError: (err) => toast.error(describeAdminQuestionMutationError(err, "Xóa câu hỏi thất bại")),
  });

  const bulkMutation = useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: WritingQuestionStatus }) =>
      bulkSetAdminQuestionStatus(ids, status),
    onSuccess: (result) => {
      toast.success(`Đã cập nhật ${result.matchedCount} câu hỏi.`);
      // Invalidate every singular question detail (and surface caches) — the
      // `["admin", "question"]` prefix covers all touched ids at once.
      void Promise.all([
        invalidateList(),
        queryClient.invalidateQueries({ queryKey: ["admin", "question"] }),
      ]);
      options.onBulkStatusSuccess?.();
    },
    onError: (err) => toast.error(describeAdminQuestionMutationError(err, "Cập nhật theo lô thất bại")),
  });

  const removeWatermarkMutation = useMutation({
    mutationFn: (id: string) => removeAdminQuestionWatermark(id),
    onSuccess: (_data, id) => {
      toast.success(
        "Đã xóa watermark & upload lại. Vui lòng kiểm tra lại số liệu chart trước khi publish.",
      );
      void invalidateQuestion(id);
    },
    // Invalidate on error too: the server may have finished the pipeline and
    // updated the doc even though the client-perceived request failed (e.g.
    // a proxy timeout on the multi-minute worst case) — a stale list cache
    // must not hide a successful server-side update.
    onError: (err, id) => {
      toast.error(describeRemoveWatermarkError(err));
      void invalidateQuestion(id);
    },
  });

  // R2-only upload; no invalidation (DB unchanged until form Save).
  const uploadImageMutation = useMutation({
    mutationFn: (params: { file: File; existingImageUrl?: string; questionId?: string }) =>
      uploadAdminQuestionImage(params),
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Tải ảnh lên thất bại"),
  });

  // Learning-surface edits (cached guide/collocations/essay). Invalidate on
  // error too: a client-perceived timeout may still have landed the write, and
  // a stale cache would hide the server's new stamp (same hedge as watermark).

  const updateWritingGuideMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: AdminWritingGuidePatch }) =>
      updateAdminQuestionWritingGuide(id, body),
    onSuccess: (data, variables) => {
      toast.success("Đã lưu hướng dẫn.");
      toastSurfaceSpendWarning(data.cascade);
      void invalidateSurfaces(variables.id, "writing-guide");
    },
    onError: (err, variables) => {
      toast.error(describeAdminQuestionMutationError(err, "Lưu hướng dẫn thất bại"));
      void invalidateSurfaces(variables.id, "writing-guide");
    },
  });

  const updateCollocationsMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: AdminCollocationsPatch }) =>
      updateAdminQuestionCollocations(id, body),
    onSuccess: (data, variables) => {
      toast.success("Đã lưu collocations.");
      toastSurfaceSpendWarning(data.cascade);
      void invalidateSurfaces(variables.id, "collocations");
    },
    onError: (err, variables) => {
      toast.error(describeAdminQuestionMutationError(err, "Lưu collocations thất bại"));
      void invalidateSurfaces(variables.id, "collocations");
    },
  });

  const updateSampleEssayMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: AdminSampleEssayPatch }) =>
      updateAdminQuestionSampleEssay(id, body),
    onSuccess: (_data, variables) => {
      toast.success("Đã lưu bài mẫu.");
      void invalidateSurfaces(variables.id, "sample-essay");
    },
    onError: (err, variables) => {
      toast.error(describeAdminQuestionMutationError(err, "Lưu bài mẫu thất bại"));
      void invalidateSurfaces(variables.id, "sample-essay");
    },
  });

  const regenerateWritingGuideMutation = useMutation({
    mutationFn: (id: string) => regenerateAdminQuestionWritingGuide(id),
    onSuccess: (_data, id) => {
      toast.success("Đã tạo hướng dẫn. Kiểm tra tab Bài mẫu nếu essay bị stale.");
      void invalidateAllSurfaces(id);
    },
    onError: (err, id) => {
      toast.error(err instanceof Error ? err.message : "Tạo hướng dẫn thất bại");
      void invalidateAllSurfaces(id);
    },
  });

  const regenerateCollocationsMutation = useMutation({
    mutationFn: (id: string) => regenerateAdminQuestionCollocations(id),
    onSuccess: (_data, id) => {
      toast.success("Đã tạo collocations. Kiểm tra tab Bài mẫu nếu essay bị stale.");
      void invalidateAllSurfaces(id);
    },
    onError: (err, id) => {
      toast.error(err instanceof Error ? err.message : "Tạo collocations thất bại");
      void invalidateAllSurfaces(id);
    },
  });

  const regenerateSampleEssayMutation = useMutation({
    mutationFn: (id: string) => regenerateAdminQuestionSampleEssay(id),
    onSuccess: (_data, id) => {
      toast.success("Đã tạo bài mẫu theo framework hiện tại.");
      void invalidateAllSurfaces(id);
    },
    onError: (err, id) => {
      toast.error(err instanceof Error ? err.message : "Tạo bài mẫu thất bại");
      void invalidateAllSurfaces(id);
    },
  });

  return {
    createMutation,
    updateMutation,
    statusMutation,
    archiveMutation,
    bulkMutation,
    removeWatermarkMutation,
    uploadImageMutation,
    updateWritingGuideMutation,
    updateCollocationsMutation,
    updateSampleEssayMutation,
    regenerateWritingGuideMutation,
    regenerateCollocationsMutation,
    regenerateSampleEssayMutation,
    invalidateList,
    invalidateQuestion,
  };
}
