import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { GradingLogicAnalysisSection } from "../src/app/components/grading-logic-analysis-section.tsx";

(globalThis as { React?: typeof React }).React = React;

const testI18n = i18next.createInstance().use(initReactI18next);
await testI18n.init({
  lng: "vi",
  resources: {
    vi: {
      common: {
        grading: {
          logicAnalysis: {
            title: "TITLE_MARKER: Phân tích chuỗi lập luận",
            currentLabel: "Lập luận hiện tại",
            currentLogicHint: "(Current Logic)",
            problemLabel: "Vấn đề",
            problemHint: "(Logical Flaw)",
            recommendedLabel: "Lập luận nên viết",
            recommendedHint: "(Recommended Path)",
            essayQuoteLabel: "QUOTE_LABEL_MARKER: Câu trong bài",
            comparisonLabel: "COMPARISON_LABEL_MARKER: So sánh trước – sau",
            whatChangedLabel: "WHAT_CHANGED_MARKER: Đã thay đổi gì",
            whyClearerLabel: "WHY_CLEARER_MARKER: Vì sao rõ hơn",
            historicalPlaceholder: {
              body: "PLACEHOLDER_MARKER: Bài này được chấm trước khi có tính năng.",
            },
          },
        },
      },
    },
  },
});

const sampleLogic = [
  {
    currentLogic: "CURRENT_MARKER: existing chain",
    problem: "PROBLEM_MARKER: circular",
    recommendedLogic: "RECOMMENDED_MARKER: proper chain",
    flawType: "circular_reasoning",
  },
];

const anchoredLogic = [
  {
    currentLogic: "CURRENT_MARKER: existing chain",
    problem: "PROBLEM_MARKER: circular",
    recommendedLogic: "RECOMMENDED_MARKER: proper chain",
    flawType: "Missing Consequence",
    essayQuote: "ESSAY_QUOTE_MARKER: the sentence from the essay",
    whatChanged: "WHAT_CHANGED_TEXT_MARKER: added bridge link",
    whyClearer: "WHY_CLEARER_TEXT_MARKER: answers the prompt",
  },
];

function render(
  props: React.ComponentProps<typeof GradingLogicAnalysisSection>,
): string {
  return renderToStaticMarkup(
    <I18nextProvider i18n={testI18n}>
      <GradingLogicAnalysisSection {...props} />
    </I18nextProvider>,
  );
}

describe("GradingLogicAnalysisSection — fail-closed placeholder", () => {
  it("renders 3-column cards when task2 has logicAnalysis data", () => {
    const html = render({ logicAnalysis: sampleLogic, task: "task2" });
    assert.match(html, /TITLE_MARKER/u);
    assert.match(html, /CURRENT_MARKER/u);
    assert.match(html, /PROBLEM_MARKER/u);
    assert.match(html, /RECOMMENDED_MARKER/u);
    assert.doesNotMatch(html, /PLACEHOLDER_MARKER/u);
  });

  it("renders placeholder card when task2 is missing logicAnalysis (historical)", () => {
    const html = render({ logicAnalysis: undefined, task: "task2" });
    assert.match(html, /TITLE_MARKER/u);
    assert.match(html, /PLACEHOLDER_MARKER/u);
    assert.doesNotMatch(html, /CURRENT_MARKER/u);
  });

  it("renders placeholder card when task2 has empty logicAnalysis array", () => {
    const html = render({ logicAnalysis: [], task: "task2" });
    assert.match(html, /TITLE_MARKER/u);
    assert.match(html, /PLACEHOLDER_MARKER/u);
  });

  it("renders nothing when task1 is missing logicAnalysis (fail-closed)", () => {
    const html = render({ logicAnalysis: undefined, task: "task1" });
    assert.equal(html, "");
  });

  it("renders nothing when task is undefined and data is missing (fail-closed)", () => {
    const html = render({ logicAnalysis: undefined, task: undefined });
    assert.equal(html, "");
  });

  it("renders nothing when task1 has empty logicAnalysis array (fail-closed)", () => {
    const html = render({ logicAnalysis: [], task: "task1" });
    assert.equal(html, "");
  });
});

describe("GradingLogicAnalysisSection — before/after comparison strip", () => {
  it("renders the essay quote and the comparison strip for a full-field entry", () => {
    const html = render({ logicAnalysis: anchoredLogic, task: "task2" });
    assert.match(html, /ESSAY_QUOTE_MARKER/u);
    assert.match(html, /QUOTE_LABEL_MARKER/u);
    assert.match(html, /COMPARISON_LABEL_MARKER/u);
    assert.match(html, /WHAT_CHANGED_TEXT_MARKER/u);
    assert.match(html, /WHY_CLEARER_TEXT_MARKER/u);
    assert.doesNotMatch(html, /PLACEHOLDER_MARKER/u);
  });

  it("hides the quote and strip for a legacy four-field entry", () => {
    const html = render({ logicAnalysis: sampleLogic, task: "task2" });
    assert.match(html, /CURRENT_MARKER/u);
    assert.match(html, /PROBLEM_MARKER/u);
    assert.match(html, /RECOMMENDED_MARKER/u);
    assert.match(html, /circular_reasoning/u);
    assert.doesNotMatch(html, /QUOTE_LABEL_MARKER/u);
    assert.doesNotMatch(html, /COMPARISON_LABEL_MARKER/u);
    assert.doesNotMatch(html, /WHAT_CHANGED_MARKER/u);
    assert.doesNotMatch(html, /WHY_CLEARER_MARKER/u);
  });

  it("renders a single-row strip when only whatChanged is present", () => {
    const html = render({
      logicAnalysis: [
        {
          currentLogic: "CURRENT_MARKER: existing chain",
          problem: "PROBLEM_MARKER: circular",
          recommendedLogic: "RECOMMENDED_MARKER: proper chain",
          essayQuote: "ESSAY_QUOTE_MARKER: the sentence from the essay",
          whatChanged: "WHAT_CHANGED_TEXT_MARKER: added bridge link",
        },
      ],
      task: "task2",
    });
    assert.match(html, /COMPARISON_LABEL_MARKER/u);
    assert.match(html, /WHAT_CHANGED_TEXT_MARKER/u);
    assert.doesNotMatch(html, /WHY_CLEARER_MARKER/u);
  });

  it("renders the strip without a quote when only the comparison fields exist", () => {
    const html = render({
      logicAnalysis: [
        {
          currentLogic: "CURRENT_MARKER: existing chain",
          problem: "PROBLEM_MARKER: circular",
          recommendedLogic: "RECOMMENDED_MARKER: proper chain",
          whatChanged: "WHAT_CHANGED_TEXT_MARKER: added bridge link",
          whyClearer: "WHY_CLEARER_TEXT_MARKER: answers the prompt",
        },
      ],
      task: "task2",
    });
    assert.match(html, /COMPARISON_LABEL_MARKER/u);
    assert.doesNotMatch(html, /QUOTE_LABEL_MARKER/u);
    assert.doesNotMatch(html, /ESSAY_QUOTE_MARKER/u);
  });
});

describe("GradingResults composition — logic-analysis wiring", () => {
  const source = readFileSync(
    fileURLToPath(
      new URL("../src/app/components/GradingResults.tsx", import.meta.url),
    ),
    "utf8",
  );

  it("passes question?.task down to GradingLogicAnalysisSection", () => {
    assert.match(
      source,
      /<GradingLogicAnalysisSection[\s\S]*?logicAnalysis=\{result\.logicAnalysis\}[\s\S]*?task=\{question\?\.task\}[\s\S]*?\/>/u,
    );
  });
});
