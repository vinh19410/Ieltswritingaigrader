import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { InlineErrorCriterion } from "@writebuddy/contracts";
import { CRITERION_STYLES } from "../src/app/components/grading-inline-error-criterion-styles.ts";
import {
  CRITERION_TAB_VALUE_BY_CRITERION,
  getCriterionTabValue,
} from "../src/app/components/grading-criterion-tab-values.ts";
import { getGradingAnnotationSelectionState } from "../src/app/components/grading-annotation-selection.ts";
import { createEssayAnnotationModel } from "../src/app/components/essay-annotation-view.tsx";

const expectedTabValues: Record<InlineErrorCriterion, string> = {
  taskResponse: "taskResponse",
  coherenceCohesion: "coherence",
  lexicalResource: "lexical",
  grammaticalRange: "grammar",
};

describe("criterion tab navigation helpers", () => {
  it("maps inline error criteria to score tab values", () => {
    assert.deepEqual(CRITERION_TAB_VALUE_BY_CRITERION, expectedTabValues);
    assert.equal(getCriterionTabValue("lexicalResource"), "lexical");
    assert.equal(getCriterionTabValue(undefined), null);
  });

  it("keeps inactive and active criterion color tokens on tab triggers", () => {
    const tokenChecks: Record<InlineErrorCriterion, string[]> = {
      taskResponse: ["bg-criterion-tr-soft", "text-criterion-tr-foreground", "data-[state=active]:border-criterion-tr-solid"],
      coherenceCohesion: ["bg-criterion-cc-soft", "text-criterion-cc-foreground", "data-[state=active]:border-criterion-cc-solid"],
      lexicalResource: ["bg-criterion-lr-soft", "text-criterion-lr-foreground", "data-[state=active]:border-criterion-lr-solid"],
      grammaticalRange: ["bg-criterion-gra-soft", "text-criterion-gra-foreground", "data-[state=active]:border-criterion-gra-solid"],
    };

    for (const [criterion, expectedTokens] of Object.entries(tokenChecks) as [InlineErrorCriterion, string[]][]) {
      const tabTriggerClass = CRITERION_STYLES[criterion].tabTriggerClass;
      for (const token of expectedTokens) {
        assert.match(tabTriggerClass, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      }
    }
  });

  it("selects the matching criterion tab and flash target for clicked essay highlights", () => {
    const selection = getGradingAnnotationSelectionState({
      id: "essay-annotation-2-0",
      criterion: "lexicalResource",
    });

    assert.deepEqual(selection, {
      activeAnnotationId: "essay-annotation-2-0",
      activeCriterionTab: "lexical",
    });
  });

  it("keeps a flash target without forcing a criterion tab for legacy uncategorized highlights", () => {
    const selection = getGradingAnnotationSelectionState({
      id: "essay-annotation-legacy-0",
    });

    assert.deepEqual(selection, {
      activeAnnotationId: "essay-annotation-legacy-0",
      activeCriterionTab: null,
    });
  });

  it("treats malformed saved criteria as uncategorized annotations", () => {
    const model = createEssayAnnotationModel("The essay has a malformed saved issue.", [
      {
        category: "Legacy",
        count: 1,
        examples: [
          {
            text: "malformed saved issue",
            correction: "The essay has a corrected saved issue.",
            explanation: "Legacy data can contain unexpected criterion values.",
            criterion: "writing" as never,
          },
        ],
      },
    ]);

    assert.equal(model.items[0]?.criterion, undefined);
    const annotation = model.segments.find((segment) => segment.kind === "annotation");
    assert.equal(annotation?.criterion, undefined);
  });
});
