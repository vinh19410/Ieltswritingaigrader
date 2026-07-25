import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  composePdfFromCanvas,
  formatGradingPdfFilename,
  PDF_PAGE_MARGIN_MM,
  renderAndDownloadGradingPdf,
  renderGradingPdfToUint8Array,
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

type AddImageCall = {
  x: number;
  y: number;
  w: number;
  h: number;
};

class FakeJsPdf implements JsPdfLike {
  internal = {
    pageSize: {
      getWidth: () => 210,
      getHeight: () => 297,
    },
  };
  pages = 0;
  saved: string[] = [];
  images: AddImageCall[] = [];
  addImage(
    _imageData: string,
    _format: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    this.images.push({ x, y, w, h });
  }
  addPage() {
    this.pages += 1;
  }
  save(filename: string) {
    this.saved.push(filename);
  }
  output(_type: "arraybuffer") {
    return new ArrayBuffer(4);
  }
}

function installMinimalDom(
  styleSheets: Array<{ href: string | null; cssRules: Array<{ cssText: string }> }> = [],
) {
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
    styleSheets,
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

  it("places every page slice inside top/bottom margins (not flush to edges)", () => {
    const previousDocument = globalThis.document;
    // @ts-expect-error minimal canvas/document for paging
    globalThis.document = {
      createElement(tag: string) {
        if (tag !== "canvas") return {};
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
      },
    };

    try {
      // Tall canvas forces multi-page A4 slices (210×297mm content area with margins).
      const tall = { width: 794, height: 4000 } as HTMLCanvasElement;
      const doc = composePdfFromCanvas(tall, FakeJsPdf) as FakeJsPdf;

      assert.ok(doc.images.length >= 2, "expected multi-page composition");
      const margin = PDF_PAGE_MARGIN_MM;
      const contentWidth = 210 - margin * 2;
      for (const image of doc.images) {
        assert.equal(image.x, margin);
        assert.equal(image.y, margin);
        assert.equal(image.w, contentWidth);
        assert.ok(image.h <= 297 - margin * 2 + 0.01);
      }
    } finally {
      globalThis.document = previousDocument;
    }
  });
});

describe("renderAndDownloadGradingPdf", () => {
  it("loads html2canvas-pro (oklch support) instead of upstream html2canvas", () => {
    // Tailwind v4 + theme.css emit oklch(); html2canvas@1.4.1 throws
    // "Attempting to parse an unsupported color function \"oklch\"".
    const exportSourcePath = join(
      dirname(fileURLToPath(import.meta.url)),
      "../src/app/components/grading-result-pdf-export.ts",
    );
    const source = readFileSync(exportSourcePath, "utf8");
    assert.match(source, /import\(["']html2canvas-pro["']\)/);
    assert.equal(/import\(["']html2canvas["']\)/.test(source), false);
  });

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
    const dom = installMinimalDom([
      {
        href: "/assets/index.css",
        cssRules: [{ cssText: ".flex { display: flex; }" }],
      },
    ]);
    const fakePdf = new FakeJsPdf();
    let unmounted = 0;
    let rendered = 0;
    let clonedStyles = "";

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
        html2canvas: async (_host, options) => {
          const onclone = options?.onclone as
            | ((clonedDocument: Document, clonedElement: HTMLElement) => void)
            | undefined;
          const clonedDocument = {
            head: {
              appendChild(node: { textContent: string | null }) {
                clonedStyles = node.textContent ?? "";
              },
            },
            createElement() {
              return {
                textContent: null as string | null,
                setAttribute() {},
              };
            },
          };
          onclone?.(clonedDocument as unknown as Document, {} as HTMLElement);
          return ({ width: 794, height: 400 }) as HTMLCanvasElement;
        },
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
      assert.equal(clonedStyles, ".flex { display: flex; }");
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

describe("renderGradingPdfToUint8Array", () => {
  it("rejects in non-browser environments without a document", async () => {
    const previous = globalThis.document;
    // @ts-expect-error intentional delete for node test
    delete globalThis.document;
    try {
      await assert.rejects(
        () => renderGradingPdfToUint8Array(makeDocument()),
        /browser document/i,
      );
    } finally {
      globalThis.document = previous;
    }
  });

  it("returns PDF bytes and filename via the shared capture pipeline (no download side effect)", async () => {
    const dom = installMinimalDom([
      { href: "/assets/index.css", cssRules: [{ cssText: ".flex { display: flex; }" }] },
    ]);
    let unmounted = 0;
    const outputBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF

    try {
      const { bytes, filename } = await renderGradingPdfToUint8Array(makeDocument(), {}, {
        createRoot: () => ({
          render() {},
          unmount() {
            unmounted += 1;
          },
        }),
        html2canvas: async () => ({ width: 794, height: 400 }) as HTMLCanvasElement,
        jsPDF: class extends FakeJsPdf {
          save() {
            throw new Error("save() must not be called by the byte-array export path");
          }
          output(_type: "arraybuffer") {
            return outputBytes.buffer;
          }
        },
      });

      assert.ok(bytes instanceof Uint8Array);
      assert.deepEqual([...bytes], [0x25, 0x50, 0x44, 0x46]);
      assert.match(filename, /^writebuddy-grading-single-/);
      assert.equal(unmounted, 1);
      assert.equal(dom.bodyChildren.length, 0);
    } finally {
      dom.restore();
    }
  });
});
