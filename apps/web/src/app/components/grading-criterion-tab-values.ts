import type { InlineErrorCriterion } from "@writebuddy/contracts";

export type CriterionTabValue = "taskResponse" | "coherence" | "lexical" | "grammar";

export const CRITERION_TAB_VALUE_BY_CRITERION: Record<InlineErrorCriterion, CriterionTabValue> = {
  taskResponse: "taskResponse",
  coherenceCohesion: "coherence",
  lexicalResource: "lexical",
  grammaticalRange: "grammar",
};

export function getCriterionTabValue(criterion?: InlineErrorCriterion): CriterionTabValue | null {
  return criterion ? CRITERION_TAB_VALUE_BY_CRITERION[criterion] : null;
}
