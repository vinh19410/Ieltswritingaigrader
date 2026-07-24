import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GradingResult } from "../app-flow-store";
import {
  buildFullTestGradingPdfDocument,
  buildSingleGradingPdfDocument,
  collectTopErrorExamples,
  PDF_EXPORT_MAX_ERROR_EXAMPLES,
} from "./grading-result-pdf-export-model";
import { fullTestOverallBand } from "./full-test-overall-band";

function makeCriteria(band: number) {
  return {
    band,
    description: `Band ${band} description`,
    strengths: [{ text: "Solid structure", canUpgradeFurther: true, upgradeHint: "Add examples" }, "Clear thesis"],
    weaknesses: ["Limited development"],
    suggestions: [
      {
        problem: "Vague claim",
        fix: "Add specific evidence",
        explanation: "Examiners reward concrete support",
      },
      "Expand body paragraphs",
    ],
  };
}

function makeResult(overrides: Partial<GradingResult> = {}): GradingResult {
  return {
    overallBand: 6.5,
    taskResponse: makeCriteria(6.5),
    coherenceCohesion: makeCriteria(6.5),
    lexicalResource: makeCriteria(6),
    grammaticalRange: makeCriteria(7),
    errors: [
      {
        category: "Articles",
        count: 2,
        examples: [
          {
            text: "a apple",
            correction: "an apple",
            explanation: "Use an before vowel sounds",
            criterion: "grammaticalRange",
          },
          {
            text: "the peoples",
            correction: "people",
            explanation: "People is already plural",
            criterion: "grammaticalRange",
          },
        ],
      },
    ],
    strengthsSummary: ["Clear position", "Good cohesion", "Adequate range", "Few grammar slips", "Readable tone"],
    fullEssayRewrite: "Improved essay body.",
    wordCount: 280,
    wordCountWarning: undefined,
    ...overrides,
  };
}

describe("collectTopErrorExamples", () => {
  it("caps total examples", () => {
    const errors = Array.from({ length: 20 }, (_, i) => ({
      category: `c${i}`,
      count: 1,
      examples: [
        {
          text: `t${i}`,
          correction: `c${i}`,
          explanation: `e${i}`,
          criterion: "lexicalResource" as const,
        },
      ],
    }));
    assert.equal(collectTopErrorExamples(errors).length, PDF_EXPORT_MAX_ERROR_EXAMPLES);
  });
});

describe("buildSingleGradingPdfDocument", () => {
  it("builds a compact study report with normalized criterion bullets", () => {
    const doc = buildSingleGradingPdfDocument({
      result: makeResult(),
      essayContent: "This is my essay about education in Việt Nam.",
      question: {
        task: "task2",
        type: "opinion",
        title: "Education",
        prompt: "Some people think...",
      },
      exportedAt: new Date("2026-07-21T10:00:00.000Z"),
    });

    assert.equal(doc.mode, "single");
    assert.equal(doc.overallBand, 6.5);
    assert.equal(doc.sections.length, 1);
    const section = doc.sections[0]!;
    assert.equal(section.taskLabel, "Task 2");
    assert.equal(section.essay, "This is my essay about education in Việt Nam.");
    assert.equal(section.improvedEssay, "Improved essay body.");
    assert.equal(section.criteria.length, 4);
    assert.ok(section.criteria[0]!.strengths.includes("Solid structure"));
    assert.ok(section.criteria[0]!.strengths.includes("Clear thesis"));
    assert.match(section.criteria[0]!.suggestions[0]!, /Vague claim/);
    assert.equal(section.topErrors.length, 2);
    assert.deepEqual(section.strengthsSummary?.slice(0, 2), ["Clear position", "Good cohesion"]);
  });

  it("omits optional sections when fields are missing", () => {
    const doc = buildSingleGradingPdfDocument({
      result: makeResult({
        fullEssayRewrite: undefined,
        strengthsSummary: undefined,
        wordCountWarning: undefined,
        errors: [],
      }),
      essayContent: "   ",
    });
    const section = doc.sections[0]!;
    assert.equal(section.improvedEssay, undefined);
    assert.equal(section.strengthsSummary, undefined);
    assert.equal(section.essay, undefined);
    assert.equal(section.topErrors.length, 0);
    assert.equal(section.wordCountWarning, undefined);
  });

  it("exports under word-count warnings but ignores legacy over status", () => {
    const underDoc = buildSingleGradingPdfDocument({
      result: makeResult({
        wordCountWarning: {
          status: "under",
          min: 250,
          count: 200,
          messageVi: "Thiếu từ",
        },
      }),
    });
    assert.equal(underDoc.sections[0]!.wordCountWarning, "Thiếu từ");

    const overDoc = buildSingleGradingPdfDocument({
      result: makeResult({
        wordCountWarning: {
          status: "over",
          min: 250,
          max: 340,
          count: 400,
          messageVi: "Hơi dài",
        },
      }),
    });
    assert.equal(overDoc.sections[0]!.wordCountWarning, undefined);
  });

  it("uses an advisory-only fallback when no disclaimer is provided", () => {
    const single = buildSingleGradingPdfDocument({ result: makeResult() });
    const full = buildFullTestGradingPdfDocument({
      task1Result: makeResult({ overallBand: 6 }),
      task2Result: makeResult({ overallBand: 7 }),
    });

    assert.equal(single.disclaimer, "Scores and feedback are for reference only. Official IELTS results may differ.");
    assert.equal(full.disclaimer, "Scores and feedback are for reference only. Official IELTS results may differ.");
    assert.doesNotMatch(single.disclaimer, /AI/i);
    assert.doesNotMatch(full.disclaimer, /AI/i);
  });
});

describe("buildFullTestGradingPdfDocument", () => {
  it("merges overall using fullTestOverallBand and both task sections", () => {
    const task1 = makeResult({ overallBand: 6 });
    const task2 = makeResult({ overallBand: 7 });
    const doc = buildFullTestGradingPdfDocument({
      task1Result: task1,
      task2Result: task2,
      task1EssayContent: "Task 1 essay",
      task2EssayContent: "Task 2 essay",
      task1Question: {
        task: "task1",
        type: "line-graph",
        title: "Graph",
        prompt: "The chart shows...",
      },
      task2Question: {
        task: "task2",
        type: "discussion",
        title: "Discussion",
        prompt: "Discuss both views...",
      },
    });

    assert.equal(doc.mode, "full-test");
    assert.equal(doc.overallBand, fullTestOverallBand(6, 7));
    assert.equal(doc.task1Band, 6);
    assert.equal(doc.task2Band, 7);
    assert.equal(doc.sections.length, 2);
    assert.equal(doc.sections[0]!.taskKey, "task1");
    assert.equal(doc.sections[1]!.taskKey, "task2");
    assert.equal(doc.sections[0]!.essay, "Task 1 essay");
    assert.equal(doc.sections[1]!.essay, "Task 2 essay");
  });

  it("keeps unavailable sections for missing or no-response tasks", () => {
    const task2 = makeResult({ overallBand: 6.5 });
    const partialMissing = buildFullTestGradingPdfDocument({
      task1Result: null,
      task2Result: task2,
    });
    assert.equal(partialMissing.sections[0]!.unavailable, true);
    assert.equal(partialMissing.sections[1]!.unavailable, undefined);
    assert.equal(partialMissing.overallBand, undefined);

    const emptyCriteria = {
      band: 0 as const,
      description: "No response",
      strengths: [] as string[],
      weaknesses: [] as string[],
      suggestions: [] as string[],
    };
    const noResponsePartial = buildFullTestGradingPdfDocument({
      task1Result: {
        status: "no_response",
        overallBand: 0,
        wordCount: 0,
        taskResponse: emptyCriteria,
        coherenceCohesion: emptyCriteria,
        lexicalResource: emptyCriteria,
        grammaticalRange: emptyCriteria,
        errors: [],
      },
      task2Result: task2,
    });
    assert.equal(noResponsePartial.sections[0]!.unavailable, true);
    assert.match(noResponsePartial.sections[0]!.unavailableReason ?? "", /No response|no response/i);
    assert.equal(noResponsePartial.overallBand, fullTestOverallBand(0, 6.5));
  });
});
