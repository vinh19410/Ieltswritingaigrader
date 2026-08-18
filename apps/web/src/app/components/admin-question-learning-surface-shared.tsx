import { useCallback, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";

/** Freshness of a cached surface as reported by the admin surface GETs. */
export type SurfaceValidity = "current" | "stale" | "legacy";

/**
 * Pure mapping from a surface's `validity` to the banner the tab renders:
 * `stale` and `legacy` get their copy, `current` gets none. Exported for unit
 * tests.
 */
export function surfaceBannerKind(validity: SurfaceValidity): "none" | "stale" | "legacy" {
  if (validity === "stale") return "stale";
  if (validity === "legacy") return "legacy";
  return "none";
}

/**
 * Editor draft state that resets whenever the server value's identity key
 * moves (the cache `generatedAt` — every surface write restamps it): local
 * edits survive background refetches of the same cache, but a save (or any
 * server-side restamp) brings the draft back to the stored content.
 */
export function useSurfaceDraft<T>(serverValue: T | undefined, resetKey: string | null) {
  const [draftState, setDraftState] = useState<{ key: string | null; value: T } | null>(null);

  const draft = draftState && draftState.key === resetKey ? draftState.value : serverValue;
  const setDraft = useCallback(
    (value: T) => setDraftState({ key: resetKey, value }),
    [resetKey],
  );
  const dirty =
    draftState !== null &&
    draftState.key === resetKey &&
    serverValue !== undefined &&
    JSON.stringify(draftState.value) !== JSON.stringify(serverValue);

  return { draft, setDraft, dirty };
}

/** Cache absent. The API 404s an unparseable cache the same way — one empty state covers both. */
export const SURFACE_EMPTY_MESSAGE =
  "Chưa có cache. Dùng nút Tạo lại theo framework hiện tại phía trên (tốn token AI, tạo cả 3 tab).";
export const SURFACE_UNPARSEABLE_MESSAGE =
  "Cache vắng hoặc không đọc được — tạo lại bằng nút Tạo lại theo framework hiện tại phía trên.";
export const ESSAY_EMPTY_MESSAGE =
  "Chưa có bài mẫu ở framework hiện tại. Dùng nút Tạo lại theo framework hiện tại phía trên để tạo cả 3 nội dung.";

/** Fixed spend warning on the guide/collocations tabs of a published question, shown before any Save. */
export const SURFACE_PUBLISHED_SPEND_HINT =
  "Đề đang published. Lưu sẽ làm bài mẫu stale — user public GET bài mẫu có thể tốn token AI.";

/** Cache absent (or unparseable). No editor is mounted for this state. */
export function EmptySurfaceAlert({
  title = SURFACE_EMPTY_MESSAGE,
  description = SURFACE_UNPARSEABLE_MESSAGE,
}: {
  title?: string;
  description?: string;
}) {
  return (
    <Alert>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  );
}

export function StaleSurfaceBanner({ message }: { message: string }) {
  return (
    <Alert className="border-yellow-500/50 bg-yellow-50 text-yellow-900 dark:bg-yellow-950/30 dark:text-yellow-200">
      <TriangleAlert className="size-4" />
      <AlertTitle>{message}</AlertTitle>
    </Alert>
  );
}

export function PublishedSpendHint() {
  return (
    <Alert className="border-yellow-500/50 bg-yellow-50 text-yellow-900 dark:bg-yellow-950/30 dark:text-yellow-200">
      <TriangleAlert className="size-4" />
      <AlertTitle>{SURFACE_PUBLISHED_SPEND_HINT}</AlertTitle>
    </Alert>
  );
}

export function SurfaceQueryError({ error }: { error: Error }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Tải nội dung thất bại</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  );
}

export function SurfaceLoading({ label }: { label: string }) {
  return <p className="text-sm text-muted-foreground animate-pulse">{label}</p>;
}
