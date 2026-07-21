import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  composePdfFromCanvas,
  formatGradingPdfFilename,
  renderAndDownloadGradingPdf,
  withTimeout,
  type JsPdfLike,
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

class FakeJsPdf implements JsPdfLike {
  internal = {
    pageSize: {
      getWidth: () => 210,
      getHeight: () => 297,
    },
  };
  pages = 0;
  saved: string[] = [];
  addImage() {}
  addPage() {
    this.pages += 1;
  }
  save(filename: string) {
    this.saved.push(filename);
  }
}

function installMinimalDom() {
  const bodyChildren: Array<{ remove: () => void }> = [];
  const fakeDocument = {
    body: {
      appendChild(node: { remove: () => void }) {
        bodyChildren.push(node);
        return node;
      },
    },
    createElement(tag: string) {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            fillStyle: "",
            fillRect() {},
            drawImage() {},
          }),
          toDataURL: () => "data:image/jpeg;base64,page",
        };
      }
      const el = {
        style: {} as Record<string, string>,
        setAttribute() {},
        remove() {
          const idx = bodyChildren.indexOf(el);
          if (idx >= 0) bodyChildren.splice(idx, 1);
        },
      };
      return el;
    },
    fonts: { ready: Promise.resolve() },
  };

  const previousDocument = globalThis.document;
  const previousRaf = globalThis.requestAnimationFrame;
  // @ts-expect-error test double
  globalThis.document = fakeDocument;
  // @ts-expect-error test double
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  };

  return {
    bodyChildren,
    restore() {
      globalThis.document = previousDocument;
      globalThis.requestAnimationFrame = previousRaf;
    },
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

describe("withTimeout", () => {
  it("rejects when the promise never settles", async () => {
    await assert.rejects(
      () => withTimeout(new Promise(() => {}), 20, "PDF export"),
      /PDF export timed out after 20ms/,
    );
  });
});

describe("composePdfFromCanvas", () => {
  it("throws on empty canvas", () => {
    const empty = { width: 0, height: 0 } as HTMLCanvasElement;
    assert.throws(() => composePdfFromCanvas(empty, FakeJsPdf), /empty canvas/i);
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

  it("saves PDF via injected capture deps and cleans host on success", async () => {
    const dom = installMinimalDom();
    const fakePdf = new FakeJsPdf();
    let unmounted = 0;
    let rendered = 0;

    try {
      await renderAndDownloadGradingPdf(makeDocument(), {}, {
        createRoot: () => ({
          render() {
            rendered += 1;
          },
          unmount() {
            unmounted += 1;
          },
        }),
        html2canvas: async () =>
          ({
            width: 794,
            height: 400,
          }) as HTMLCanvasElement,
        jsPDF: class extends FakeJsPdf {
          constructor() {
            super();
            Object.assign(this, fakePdf);
            // keep shared saved array
            this.saved = fakePdf.saved;
            this.save = (name: string) => {
              fakePdf.saved.push(name);
            };
          }
        },
      });

      assert.equal(rendered, 1);
      assert.equal(unmounted, 1);
      assert.equal(fakePdf.saved.length, 1);
      assert.match(fakePdf.saved[0]!, /^writebuddy-grading-single-/);
      assert.equal(dom.bodyChildren.length, 0);
    } finally {
      dom.restore();
    }
  });

  it("cleans host when capture fails", async () => {
    const dom = installMinimalDom();
    let unmounted = 0;

    try {
      await assert.rejects(
        () =>
          renderAndDownloadGradingPdf(makeDocument(), {}, {
            createRoot: () => ({
              render() {},
              unmount() {
                unmounted += 1;
              },
            }),
            html2canvas: async () => {
              throw new Error("capture boom");
            },
            jsPDF: FakeJsPdf,
          }),
        /capture boom/,
      );
      assert.equal(unmounted, 1);
      assert.equal(dom.bodyChildren.length, 0);
    } finally {
      dom.restore();
    }
  });
});
