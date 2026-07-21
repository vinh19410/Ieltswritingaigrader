import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatGradingPdfFilename,
  renderAndDownloadGradingPdf,
} from "../src/app/components/grading-result-pdf-export.ts";
import type { PdfExportDocument } from "../src/app/components/grading-result-pdf-export-model.ts";

function makeDocument(): PdfExportDocument {
  return {
    mode: "single",
    brand: "WriteBuddy",
    exportedAtIso: "2026-07-21T10:00:00.000Z",
    title: "Grading Report",
    overallBand: 6.5,
    disclaimer: "Advisory only",
    sections: [
      {
        taskKey: "single",
        taskLabel: "Task 2",
        overallBand: 6.5,
        criteria: [
          {
            key: "taskResponse",
            label: "Task Response",
            band: 6.5,
            description: "ok",
            strengths: [],
            weaknesses: [],
            suggestions: [],
          },
        ],
        topErrors: [],
      },
    ],
  };
}

describe("formatGradingPdfFilename", () => {
  it("builds writebuddy-grading-{mode}-{stamp}.pdf", () => {
    assert.equal(
      formatGradingPdfFilename("single", "2026-07-21T10:00:00.000Z"),
      "writebuddy-grading-single-2026-07-21T10-00.pdf",
    );
    assert.equal(
      formatGradingPdfFilename("full-test", "2026-07-21T10:00:00.000Z"),
      "writebuddy-grading-full-test-2026-07-21T10-00.pdf",
    );
  });
});

describe("renderAndDownloadGradingPdf", () => {
  it("exports a function for one-click capture download", () => {
    assert.equal(typeof renderAndDownloadGradingPdf, "function");
  });

  it("rejects in non-browser environments without a document", async () => {
    const previous = globalThis.document;
    // @ts-expect-error intentional delete for node test
    delete globalThis.document;
    try {
      await assert.rejects(
        () => renderAndDownloadGradingPdf(makeDocument()),
        /browser document/i,
      );
    } finally {
      globalThis.document = previous;
    }
  });
});
