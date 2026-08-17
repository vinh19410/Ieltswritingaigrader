import type { AdminWritingQuestionResponse } from "@writebuddy/contracts";

export type SurfaceFlagKind = "writing-guide" | "collocations" | "sample-essay";

export const SURFACE_FLAG_LABEL: Record<SurfaceFlagKind, string> = {
  "writing-guide": "Hướng dẫn viết",
  collocations: "Collocations",
  "sample-essay": "Bài mẫu",
};

export function missingSurfaceKinds(question: AdminWritingQuestionResponse): SurfaceFlagKind[] {
  const missing: SurfaceFlagKind[] = [];
  if (!question.hasWritingGuide) missing.push("writing-guide");
  if (!question.hasCollocations) missing.push("collocations");
  if (!question.hasSampleEssay) missing.push("sample-essay");
  return missing;
}

/** Soft publish warning: only draft → published when at least one surface is cold. */
export function buildPublishWarningMessage(question: AdminWritingQuestionResponse): string | null {
  if (question.status !== "draft") return null;
  const missing = missingSurfaceKinds(question);
  if (missing.length === 0) return null;
  const names = missing.map((kind) => SURFACE_FLAG_LABEL[kind]).join(", ");
  return `Câu hỏi còn thiếu: ${names}. Người dùng đầu tiên sẽ chờ AI sinh nội dung. Vẫn publish?`;
}

export type SurfaceButtonKind = "writing-guide" | "collocations" | "sample-essay";

export function shouldShowRegenerateButton(
  kind: SurfaceButtonKind,
  state: { validity?: "current" | "stale" | "legacy"; empty: boolean },
): boolean {
  if (state.empty) return true;
  if (kind === "sample-essay") return state.validity === "stale" || state.validity === "legacy";
  return state.validity === "stale";
}
