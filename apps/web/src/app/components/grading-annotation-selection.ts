import type { InlineErrorCriterion } from "@writebuddy/contracts";
import { getCriterionTabValue, type CriterionTabValue } from "./grading-criterion-tab-values";

export type GradingAnnotationSelectionInput = {
  id: string;
  criterion?: InlineErrorCriterion;
};

export type GradingAnnotationSelectionState = {
  activeAnnotationId: string;
  activeCriterionTab: CriterionTabValue | null;
};

export function getGradingAnnotationSelectionState(
  annotation: GradingAnnotationSelectionInput,
): GradingAnnotationSelectionState {
  return {
    activeAnnotationId: annotation.id,
    activeCriterionTab: getCriterionTabValue(annotation.criterion),
  };
}
