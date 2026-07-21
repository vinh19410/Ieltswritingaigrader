import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PdfExportDocument } from "../src/app/components/grading-result-pdf-export-model.ts";
import {
  GradingResultPrintReport,
  type PdfExportUiLabels,
} from "../src/app/components/grading-result-print-report.tsx";

(globalThis as { React?: typeof React }).React = React;

const labels: PdfExportUiLabels = {
  overall: "Overall Band",
  strengths: "Strengths",
  improvements: "Areas for Improvement",
  suggestions: "Suggestions",
  commonErrors: "Common Errors",
  correction: "Correction",
  essay: "Essay",
  improvedEssay: "Improved Essay",
  strengthsSummary: "Strengths Summary",
  prompt: "Prompt",
  wordCount: "Word count",
  task1: "Task 1",
  task2: "Task 2",
  unavailable: "Unavailable",
};

function makeDocument(overrides: Partial<PdfExportDocument> = {}): PdfExportDocument {
  return {
    mode: "single",
    brand: "WriteBuddy",
    exportedAtIso: "2026-07-21T10:00:00.000Z",
    title: "Grading Report",
    overallBand: 6.5,
    disclaimer: "AI feedback is advisory.",
    sections: [
      {
        taskKey: "single",
        taskLabel: "Task 2",
        overallBand: 6.5,
        questionTitle: "Education",
        prompt: "Some people think education is important.",
        wordCount: 280,
        criteria: [
          {
            key: "taskResponse",
            label: "Task Response",
            band: 6.5,
            description: "Addresses the task",
            strengths: ["Clear position"],
            weaknesses: ["Limited examples"],
            suggestions: ["Add evidence"],
          },
          {
            key: "coherenceCohesion",
            label: "Coherence & Cohesion",
            band: 6.5,
            description: "Logical flow",
            strengths: ["Paragraphing"],
            weaknesses: [],
            suggestions: [],
          },
          {
            key: "lexicalResource",
            label: "Lexical Resource",
            band: 6,
            description: "Adequate range",
            strengths: [],
            weaknesses: ["Repetition"],
            suggestions: ["Use collocations"],
          },
          {
            key: "grammaticalRange",
            label: "Grammatical Range & Accuracy",
            band: 7,
            description: "Good control",
            strengths: ["Complex sentences"],
            weaknesses: [],
            suggestions: [],
          },
        ],
        strengthsSummary: ["Clear thesis"],
        essay: "Essay body with tiếng Việt.",
        topErrors: [
          {
            category: "Articles",
            text: "a apple",
            correction: "an apple",
            explanation: "Vowel sound",
          },
        ],
        improvedEssay: "Improved essay body.",
      },
    ],
    ...overrides,
  };
}

describe("GradingResultPrintReport", () => {
  it("renders linearized criteria, essay, errors, and rewrite without tabs", () => {
    const markup = renderToStaticMarkup(
      <GradingResultPrintReport document={makeDocument()} labels={labels} />,
    );

    assert.match(markup, /WriteBuddy/);
    assert.match(markup, /Grading Report/);
    assert.match(markup, /Task Response/);
    assert.match(markup, /Coherence &amp; Cohesion|Coherence & Cohesion/);
    assert.match(markup, /Lexical Resource/);
    assert.match(markup, /Grammatical Range/);
    assert.match(markup, /Essay body with tiếng Việt/);
    assert.match(markup, /Improved essay body/);
    assert.match(markup, /a apple/);
    assert.match(markup, /an apple/);
    assert.doesNotMatch(markup, /role="tablist"|data-slot="tabs"/);
    // All four criteria cards
    assert.equal((markup.match(/data-print-section="criterion"/g) ?? []).length, 4);
  });

  it("skips optional empty sections", () => {
    const doc = makeDocument({
      sections: [
        {
          taskKey: "single",
          taskLabel: "Task 2",
          overallBand: 6,
          criteria: [
            {
              key: "taskResponse",
              label: "Task Response",
              band: 6,
              description: "",
              strengths: [],
              weaknesses: [],
              suggestions: [],
            },
          ],
          topErrors: [],
        },
      ],
    });

    const markup = renderToStaticMarkup(
      <GradingResultPrintReport document={doc} labels={labels} />,
    );

    assert.doesNotMatch(markup, /Improved Essay/);
    assert.doesNotMatch(markup, /Strengths Summary/);
    assert.doesNotMatch(markup, /Common Errors/);
    assert.doesNotMatch(markup, />Essay</);
  });

  it("renders Full Test overall block and unavailable task section", () => {
    const doc = makeDocument({
      mode: "full-test",
      overallBand: 6.5,
      task1Band: 6,
      task2Band: 7,
      overallNote: "Task 2 double-weighted",
      sections: [
        {
          taskKey: "task1",
          taskLabel: "Task 1",
          unavailable: true,
          unavailableReason: "No response submitted",
          criteria: [],
          topErrors: [],
        },
        {
          taskKey: "task2",
          taskLabel: "Task 2",
          overallBand: 7,
          criteria: [
            {
              key: "taskResponse",
              label: "Task Response",
              band: 7,
              description: "ok",
              strengths: ["x"],
              weaknesses: [],
              suggestions: [],
            },
          ],
          topErrors: [],
        },
      ],
    });

    const markup = renderToStaticMarkup(
      <GradingResultPrintReport document={doc} labels={labels} />,
    );

    assert.match(markup, /Full Test|Mode/);
    assert.match(markup, /Task 1/);
    assert.match(markup, /Unavailable/);
    assert.match(markup, /No response submitted/);
    assert.match(markup, /Task 2/);
  });
});
