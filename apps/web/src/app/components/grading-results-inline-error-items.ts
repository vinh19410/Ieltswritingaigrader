import type { EssayAnnotationItem, EssayAnnotationModel } from "./essay-annotation-view";

export function getMatchedInlineErrorItems(
  annotationModel: EssayAnnotationModel | null | undefined
): EssayAnnotationItem[] {
  return annotationModel?.items.filter((item) => item.matched) ?? [];
}
