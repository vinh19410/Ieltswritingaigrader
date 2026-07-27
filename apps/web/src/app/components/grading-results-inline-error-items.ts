import type { InlineErrorCriterion } from "@writebuddy/contracts";
import type { EssayAnnotationItem, EssayAnnotationModel } from "./essay-annotation-view";
import { sortBySeverity } from "./grading-error-severity";

export type CriterionGroups = Record<InlineErrorCriterion, EssayAnnotationItem[]> & {
  uncategorized: EssayAnnotationItem[];
};

export function getMatchedInlineErrorItems(
  annotationModel: EssayAnnotationModel | null | undefined
): EssayAnnotationItem[] {
  return annotationModel?.items.filter((item) => item.matched) ?? [];
}

export function groupMatchedItemsByCriterion(
  annotationModel: EssayAnnotationModel | null | undefined
): CriterionGroups {
  const groups: CriterionGroups = {
    taskResponse: [],
    coherenceCohesion: [],
    lexicalResource: [],
    grammaticalRange: [],
    uncategorized: [],
  };

  for (const item of getMatchedInlineErrorItems(annotationModel)) {
    if (item.criterion) {
      groups[item.criterion].push(item);
    } else {
      groups.uncategorized.push(item);
    }
  }

  // Within each criterion tab, surface critical/major issues first.
  for (const key of Object.keys(groups) as Array<keyof CriterionGroups>) {
    groups[key] = sortBySeverity(groups[key]);
  }

  return groups;
}
