import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import type { PdfExportDocument } from "./grading-result-pdf-export-model";
import {
  DEFAULT_PDF_EXPORT_UI_LABELS,
  type PdfExportUiLabels,
} from "./grading-result-print-report-labels";
import {
  GRADING_PRINT_REPORT_WIDTH_PX,
  GradingResultPrintReport,
} from "./grading-result-print-report";
import {
  collectLinkedStylesheetCss,
  injectLinkedStylesheetCss,
} from "./grading-result-pdf-capture-styles";

export type { PdfExportUiLabels };

const DEFAULT_LABELS = DEFAULT_PDF_EXPORT_UI_LABELS;

const CAPTURE_TIMEOUT_MS = 45_000;
const FONT_WAIT_MS = 3_000;

/** A4 page margins (mm) so canvas slices do not flush to page edges. */
export const PDF_PAGE_MARGIN_MM = 12;

export function formatGradingPdfFilename(
  mode: PdfExportDocument["mode"],
  exportedAtIso: string,
): string {
  const stamp = exportedAtIso.replace(/[:.]/g, "-").slice(0, 16);
  return `writebuddy-grading-${mode}-${stamp}.pdf`;
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function waitForNextFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) {
        resolve();
        return;
      }
      requestAnimationFrame(() => step(remaining - 1));
    };
    step(count);
  });
}

async function waitForPrintLayout(): Promise<void> {
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => {
          setTimeout(resolve, FONT_WAIT_MS);
        }),
      ]);
    } catch {
      // Ignore font readiness failures; capture still proceeds with fallbacks.
    }
  }
  await waitForNextFrames(2);
}

export type JsPdfLike = {
  internal: { pageSize: { getWidth: () => number; getHeight: () => number } };
  addImage: (
    imageData: string,
    format: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => void;
  addPage: () => void;
  save: (filename: string) => void;
  output: (type: "arraybuffer") => ArrayBuffer;
};

export type Html2CanvasFn = (
  element: HTMLElement,
  options?: Record<string, unknown>,
) => Promise<HTMLCanvasElement>;

/** Injectable deps for unit tests (browser defaults used in production). */
export type GradingPdfRenderDeps = {
  createRoot: (container: Element | DocumentFragment) => Root;
  html2canvas: Html2CanvasFn;
  jsPDF: new (opts: object) => JsPdfLike;
};

export function composePdfFromCanvas(
  canvas: HTMLCanvasElement,
  jsPDF: new (opts: object) => JsPdfLike,
  marginMm: number = PDF_PAGE_MARGIN_MM,
): JsPdfLike {
  if (canvas.width <= 0 || canvas.height <= 0) {
    throw new Error("PDF capture produced an empty canvas");
  }

  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = Math.max(0, marginMm);
  // Content box inside margins — each page slice leaves white padding at edges.
  const contentWidth = Math.max(1, pageWidth - margin * 2);
  const contentHeight = Math.max(1, pageHeight - margin * 2);

  const pageCanvas = document.createElement("canvas");
  const pxPerMm = canvas.width / contentWidth;
  // floor so each slice fits inside the content box (keeps bottom margin).
  const pageContentHeightPx = Math.max(1, Math.floor(contentHeight * pxPerMm));
  pageCanvas.width = canvas.width;

  let renderedHeight = 0;
  let pageIndex = 0;

  while (renderedHeight < canvas.height) {
    const sliceHeight = Math.min(pageContentHeightPx, canvas.height - renderedHeight);
    // Resetting height clears the bitmap; re-acquire 2d context each slice.
    pageCanvas.height = sliceHeight;
    const pageCtx = pageCanvas.getContext("2d");
    if (!pageCtx) {
      throw new Error("Unable to create canvas context for PDF paging");
    }
    pageCtx.fillStyle = "#ffffff";
    pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    pageCtx.drawImage(
      canvas,
      0,
      renderedHeight,
      canvas.width,
      sliceHeight,
      0,
      0,
      canvas.width,
      sliceHeight,
    );

    const pageData = pageCanvas.toDataURL("image/jpeg", 0.92);
    const sliceHeightMm = (sliceHeight * contentWidth) / canvas.width;
    if (pageIndex > 0) doc.addPage();
    doc.addImage(pageData, "JPEG", margin, margin, contentWidth, sliceHeightMm);

    renderedHeight += sliceHeight;
    pageIndex += 1;
  }

  return doc;
}

function createOffscreenHost(): HTMLDivElement {
  const host = document.createElement("div");
  host.setAttribute("data-grading-pdf-export-host", "true");
  host.style.position = "fixed";
  host.style.left = "-10000px";
  host.style.top = "0";
  host.style.width = `${GRADING_PRINT_REPORT_WIDTH_PX}px`;
  host.style.background = "#ffffff";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  document.body.appendChild(host);
  return host;
}

async function resolveCaptureDeps(
  deps?: Partial<GradingPdfRenderDeps>,
): Promise<GradingPdfRenderDeps> {
  if (deps?.createRoot && deps.html2canvas && deps.jsPDF) {
    return {
      createRoot: deps.createRoot,
      html2canvas: deps.html2canvas,
      jsPDF: deps.jsPDF,
    };
  }

  // html2canvas-pro: fork with oklch/oklab/lab/lch support (Tailwind v4 + theme.css).
  // Upstream html2canvas@1.4.1 throws: Attempting to parse unsupported color function "oklch".
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  return {
    createRoot: deps?.createRoot ?? createRoot,
    html2canvas: (deps?.html2canvas ?? html2canvas) as Html2CanvasFn,
    jsPDF: (deps?.jsPDF ?? (jsPDF as unknown as new (opts: object) => JsPdfLike)),
  };
}

export type GradingPdfRenderOutput = {
  doc: JsPdfLike;
  filename: string;
};

/**
 * Mounts the linearized print report off-screen, captures it with html2canvas,
 * and composes the multi-page A4 PDF via jspdf. Shared by the download and email
 * flows so both produce byte-identical output. Capture libraries are loaded only
 * on click (dynamic import) unless deps injected.
 */
async function renderGradingPdfDocument(
  documentModel: PdfExportDocument,
  labels: Partial<PdfExportUiLabels> = {},
  deps?: Partial<GradingPdfRenderDeps>,
): Promise<GradingPdfRenderOutput> {
  if (typeof document === "undefined") {
    throw new Error("PDF export requires a browser document");
  }

  const ui = { ...DEFAULT_LABELS, ...labels };
  const host = createOffscreenHost();
  const session: { root: Root | null } = { root: null };

  try {
    return await withTimeout(
      (async () => {
        const resolved = await resolveCaptureDeps(deps);
        session.root = resolved.createRoot(host);
        flushSync(() => {
          session.root!.render(
            createElement(GradingResultPrintReport, {
              document: documentModel,
              labels: ui,
            }),
          );
        });

        await waitForPrintLayout();
        const linkedStylesheetCss = collectLinkedStylesheetCss(
          Array.from(document.styleSheets),
        );

        const canvas = await resolved.html2canvas(host, {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          logging: false,
          width: GRADING_PRINT_REPORT_WIDTH_PX,
          windowWidth: GRADING_PRINT_REPORT_WIDTH_PX,
          onclone: (clonedDocument: Document) => {
            injectLinkedStylesheetCss(clonedDocument, linkedStylesheetCss);
          },
        });

        const doc = composePdfFromCanvas(canvas, resolved.jsPDF);
        const filename = formatGradingPdfFilename(documentModel.mode, documentModel.exportedAtIso);
        return { doc, filename };
      })(),
      CAPTURE_TIMEOUT_MS,
      "PDF export",
    );
  } finally {
    session.root?.unmount();
    host.remove();
  }
}

/** Renders the report to raw PDF bytes for upload (e.g. emailing the report). */
export async function renderGradingPdfToUint8Array(
  documentModel: PdfExportDocument,
  labels: Partial<PdfExportUiLabels> = {},
  deps?: Partial<GradingPdfRenderDeps>,
): Promise<{ bytes: Uint8Array; filename: string }> {
  const { doc, filename } = await renderGradingPdfDocument(documentModel, labels, deps);
  return { bytes: new Uint8Array(doc.output("arraybuffer")), filename };
}

/** Renders the report and triggers a browser download via jsPDF's native save(). */
export async function renderAndDownloadGradingPdf(
  documentModel: PdfExportDocument,
  labels: Partial<PdfExportUiLabels> = {},
  deps?: Partial<GradingPdfRenderDeps>,
): Promise<void> {
  const { doc, filename } = await renderGradingPdfDocument(documentModel, labels, deps);
  doc.save(filename);
}
