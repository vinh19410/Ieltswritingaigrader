import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GrammarError } from "@writebuddy/contracts";
import { createEssayAnnotationModel } from "./essay-annotation-view";
import { groupMatchedItemsByCriterion } from "./grading-results-inline-error-items";

describe("createEssayAnnotationModel severity soft-parse", () => {
  it("parses severity and errorType on new results", () => {
    const errors: GrammarError[] = [
      {
        category: "Grammar",
        count: 1,
        examples: [
          {
            text: "The figure show",
            correction: "The figure shows",
            explanation: "Subject-verb agreement",
            criterion: "grammaticalRange",
            severity: "critical",
            errorType: "SVA",
            instructorGuidance: "Band 6 requires fewer grammar errors.",
          },
        ],
      },
    ];

    const model = createEssayAnnotationModel("The figure show growth.", errors);
    assert.equal(model.items[0]?.severity, "critical");
    assert.equal(model.items[0]?.errorType, "SVA");
  });

  it("keeps legacy errors without severity/errorType without throwing", () => {
    const legacyErrors = [
      {
        category: "Grammar",
        count: 1,
        examples: [
          {
            text: "The figure show",
            correction: "The figure shows",
            explanation: "SVA",
            criterion: "grammaticalRange",
          },
        ],
      },
    ] as GrammarError[];

    const model = createEssayAnnotationModel("The figure show growth.", legacyErrors);
    assert.equal(model.items.length, 1);
    assert.equal(model.items[0]?.severity, undefined);
    assert.equal(model.items[0]?.errorType, undefined);
  });

  it("ignores invalid severity values instead of crashing", () => {
    const badSeverity = [
      {
        category: "Grammar",
        count: 1,
        examples: [
          {
            text: "data is",
            correction: "data are",
            explanation: "countable",
            criterion: "grammaticalRange",
            severity: "urgent",
          },
        ],
      },
    ] as unknown as GrammarError[];

    const model = createEssayAnnotationModel("The data is high.", badSeverity);
    assert.equal(model.items[0]?.severity, undefined);
  });
});

describe("groupMatchedItemsByCriterion severity sort", () => {
  it("orders matched items by severity within a criterion tab", () => {
    const essay =
      "The figure show growth. The numbers increase. Speling error remains. Overview missing.";
    const errors: GrammarError[] = [
      {
        category: "mix",
        count: 3,
        examples: [
          {
            text: "Speling error remains",
            correction: "Spelling error remains",
            explanation: "spelling",
            criterion: "grammaticalRange",
            severity: "minor",
          },
          {
            text: "The figure show growth",
            correction: "The figure shows growth",
            explanation: "sva",
            criterion: "grammaticalRange",
            severity: "critical",
          },
          {
            text: "The numbers increase",
            correction: "The numbers increased",
            explanation: "tense",
            criterion: "grammaticalRange",
            severity: "major",
          },
        ],
      },
    ];

    const model = createEssayAnnotationModel(essay, errors);
    const groups = groupMatchedItemsByCriterion(model);
    assert.deepEqual(
      groups.grammaticalRange.map((item) => item.severity),
      ["critical", "major", "minor"]
    );
  });
});
