import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import type { InlineErrorCriterion } from "@writebuddy/contracts";
import type { GradingResult, QuestionSummary } from "../src/app/app-flow-store.ts";
import { EssayAnnotationView } from "../src/app/components/essay-annotation-view.tsx";
import { GradingResults } from "../src/app/components/GradingResults.tsx";
import { getLowestCriterion } from "../src/app/components/grading-results-score-sections.tsx";
import { QuotaUsageBanner } from "../src/app/components/quota-usage-banner.tsx";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const vi = await createTestI18n("vi");

const ESSAY =
  "Many people believes that technology make life hard.\n\nOther people is thinking it helps a lot.";

function criterion(band: number, overrides: Partial<GradingResult["taskResponse"]> = {}) {
  return {
    band,
    description: `DESCRIPTION_${band}`,
    strengths: ["STRENGTH_ITEM"],
    weaknesses: ["WEAKNESS_ITEM"],
    suggestions: [{ problem: "make life hard", fix: "complicates life", explanation: "SUGGESTION_ITEM" }],
    ...overrides,
  } as GradingResult["taskResponse"];
}

function errorExample(text: string, correction: string, by?: InlineErrorCriterion) {
  return {
    text,
    correction,
    explanation: `EXPLAIN_${correction}`,
    ...(by ? { criterion: by } : {}),
    severity: "major" as const,
  };
}

const ERRORS = [
  {
    category: "Grammar",
    count: 2,
    examples: [
      errorExample("believes", "believe", "grammaticalRange"),
      errorExample("make life hard", "complicates life", "lexicalResource"),
    ],
  },
] as GradingResult["errors"];

function gradingResult(overrides: Partial<GradingResult> = {}): GradingResult {
  return {
    overallBand: 6.5,
    taskResponse: criterion(7),
    coherenceCohesion: criterion(6.5),
    lexicalResource: criterion(6),
    grammaticalRange: criterion(6),
    errors: ERRORS,
    strengthsSummary: ["S1", "S2", "S3", "S4", "S5"],
    ...overrides,
  } as GradingResult;
}

const TASK2: QuestionSummary = {
  task: "task2",
  type: "discussion",
  title: "Technology and daily life",
  prompt: "Discuss both views and give your opinion.",
};
const TASK1: QuestionSummary = {
  task: "task1",
  type: "bar chart",
  title: "Housing tenure",
  prompt: "Summarise the information.",
  imageUrl: "https://example.test/chart.png",
};

function render(props: Partial<React.ComponentProps<typeof GradingResults>> = {}): Promise<string> {
  return renderUnderRoot(
    () => <GradingResults result={gradingResult()} question={TASK2} essayContent={ESSAY} {...props} />,
    vi,
    new QueryClient(),
  );
}

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;
const jumpBarOf = (html: string) => html.match(/<nav aria-label="Đi tới mục trong kết quả".*?<\/nav>/su)?.[0];

describe("results page", () => {
  it("shows a Task 2 result with its scores, highlighted errors and tabs", async () => {
    const html = await render();

    assert.equal(count(html, /<h1/gu), 1);
    assert.match(html, /<h1[^>]*>Technology and daily life<\/h1>/u);
    assert.match(html, /role="img" aria-label="Band tổng 6\.5 trên 9"/u);
    for (const code of ["TR", "CC", "LR", "GRA"]) {
      assert.equal(count(html, new RegExp(`aria-label="${code} [^"]*Xem nhận xét và lỗi"`, "gu")), 1);
    }
    assert.match(html, /aria-label="GRA [^"]*, 1 lỗi"/u);
    assert.equal(count(html, /aria-pressed="true"/gu), 1);
  });

  it("shows the chart and the Task 1 only sections for a Task 1 result", async () => {
    const paragraphFeedback = [
      { paragraph: "overview", quote: "Q", comment: "PARAGRAPH_COMMENT", rewrite: "R" },
    ] as GradingResult["paragraphFeedback"];
    const task1 = await render({ question: TASK1, result: gradingResult({ paragraphFeedback }) });
    const task2 = await render({ result: gradingResult({ paragraphFeedback }) });

    assert.match(task1, /<h1[^>]*>Housing tenure<\/h1>/u);
    assert.match(task1, /PARAGRAPH_COMMENT/u);
    assert.doesNotMatch(task2, /PARAGRAPH_COMMENT/u);
  });

  it("makes each highlighted error a named button, without marking it as an invalid field", async () => {
    const html = await render();

    assert.match(html, /<span[^>]*role="button" tabindex="0" aria-label="Lỗi [^"]*: believes\. Xem cách sửa"/iu);
    assert.equal(count(html, /-annotation-\d+-\d+"/gu) >= 2, true);
    assert.doesNotMatch(html, /aria-invalid="/u);
  });

  it("leaves out the strengths block for older results that have none", async () => {
    assert.match(await render(), />S1</u);
    const html = await render({ result: gradingResult({ strengthsSummary: undefined }) });
    assert.doesNotMatch(html, />S1</u);
    assert.match(html, /DESCRIPTION_7/u);
  });

  it("says so when the essay has no errors, and offers no link to them", async () => {
    const html = await render({ result: gradingResult({ errors: [] }) });

    assert.match(html, new RegExp(vi.t("common:grading.criterionNav.empty"), "u"));
    assert.doesNotMatch(jumpBarOf(html) ?? "", />Lỗi</u);
    assert.doesNotMatch(html, /-annotation-/u);
  });

  it("does not claim there are no errors when some have no criterion", async () => {
    const errors = [
      { category: "Grammar", count: 1, examples: [errorExample("believes", "believe")] },
    ] as GradingResult["errors"];
    const html = await render({ result: gradingResult({ errors }) });

    assert.doesNotMatch(html, new RegExp(vi.t("common:grading.criterionNav.empty"), "u"));
  });

  it("warns about an essay under the word count and stays quiet otherwise", async () => {
    const wordCountWarning = { status: "under", min: 250, count: 180, messageVi: "x" } as const;
    const title = new RegExp(vi.t("common:grading.wordCountWarning.underTitle"), "u");
    assert.match(await render({ result: gradingResult({ wordCountWarning }) }), title);
    assert.doesNotMatch(await render(), title);
  });

  it("links only to the sections that have something to show", async () => {
    assert.equal(jumpBarOf(await render({ result: gradingResult({ errors: [] }) })), undefined);

    const jumpBar = jumpBarOf(await render({ result: gradingResult({ submissionId: "s1" }) }));
    assert.match(jumpBar ?? "", />Tổng quan<.*>Lỗi<.*>Bài viết lại</su);
    assert.doesNotMatch(jumpBar ?? "", />Logic</u);
  });

  it("compares scores only for a revision", async () => {
    const title = vi.t("common:grading.revisionComparison");
    assert.equal((await render()).includes(title), false);
    const revised = await render({ previousResult: gradingResult({ overallBand: 6 }) });
    assert.equal(revised.includes(title), true);
  });

  it("keeps the mascot and the page header out of read-only and embedded views", async () => {
    const pointer = /Tiêu chí có band thấp nhất/u;
    assert.match(await render(), pointer);
    assert.doesNotMatch(await render({ readOnly: true }), pointer);

    const embedded = await render({ variant: "embedded" });
    assert.doesNotMatch(embedded, pointer);
    assert.equal(count(embedded, /<h1/gu), 0);
    assert.equal(jumpBarOf(embedded), undefined);
  });
});

describe("EssayAnnotationView", () => {
  it("hides the blank lines left by empty sections but keeps paragraph breaks", async () => {
    const html = await renderUnderRoot(
      () => <EssayAnnotationView content={"\n\nFirst part.\n\nSecond part.\n\n\n\n"} errors={[]} idPrefix="essay" />,
      vi,
    );
    assert.match(html, />First part\.\n\nSecond part\.</u);
  });
});

describe("getLowestCriterion", () => {
  it("settles a tie in the official IELTS order", () => {
    assert.deepEqual(getLowestCriterion(gradingResult()), {
      criterion: "lexicalResource",
      band: 6,
      isTieOfAll: false,
    });
  });

  it("reports when all four are equal", () => {
    const even = criterion(6);
    const result = gradingResult({
      taskResponse: even,
      coherenceCohesion: even,
      lexicalResource: even,
      grammaticalRange: even,
    });
    assert.deepEqual(getLowestCriterion(result), {
      criterion: "taskResponse",
      band: 6,
      isTieOfAll: true,
    });
  });
});

describe("QuotaUsageBanner", () => {
  const renderQuota = (remaining: number) =>
    renderUnderRoot(
      () => <QuotaUsageBanner quota={{ remaining, total: 3, resetAt: "2026-12-24T17:00:00.000Z" }} />,
      vi,
    );

  it("raises its urgency as submissions run out", async () => {
    assert.match(await renderQuota(2), /role="note"/u);
    assert.match(await renderQuota(1), /role="status"/u);
    assert.match(await renderQuota(0), /role="alert"/u);
  });
});
