import { createElement } from "react";
import { createRoot } from "react-dom/client";
import type { PdfExportDocument } from "./grading-result-pdf-export-model";
import {
  DEFAULT_PDF_EXPORT_UI_LABELS,
  type PdfExportUiLabels,
} from "./grading-result-print-report-labels";
import {
  GRADING_PRINT_REPORT_WIDTH_PX,
  GradingResultPrintReport,
} from "./grading-result-print-report";

export type { PdfExportUiLabels };

const DEFAULT_LABELS = DEFAULT_PDF_EXPORT_UI_LABELS;

const CAPTURE_TIMEOUT_MS = 45_000;

export function formatGradingPdfFilename(
  mode: PdfExportDocument["mode"],
  exportedAtIso: string,
): string {
  const stamp = exportedAtIso.replace(/[:.]/g, "-").slice(0, 16);
  return `writebuddy-grading-${mode}-${stamp}.pdf`;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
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
      await document.fonts.ready;
    } catch {
      // Ignore font readiness failures; capture still proceeds with fallbacks.
    }
  }
  await waitForNextFrames(2);
}

type JsPdfLike = {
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
};

function composePdfFromCanvas(canvas: HTMLCanvasElement, jsPDF: new (opts: object) => JsPdfLike) {
  if (canvas.width <= 0 || canvas.height <= 0) {
    throw new Error("PDF capture produced an empty canvas");
  }

  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const imgWidth = pageWidth;

  const pageCanvas = document.createElement("canvas");
  const pxPerMm = canvas.width / pageWidth;
  const pageHeightPx = Math.ceil(pageHeight * pxPerMm);
  pageCanvas.width = canvas.width;

  let renderedHeight = 0;
  let pageIndex = 0;

  while (renderedHeight < canvas.height) {
    const sliceHeight = Math.min(pageHeightPx, canvas.height - renderedHeight);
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
    const sliceHeightMm = (sliceHeight * imgWidth) / canvas.width;
    if (pageIndex > 0) doc.addPage();
    doc.addImage(pageData, "JPEG", 0, 0, imgWidth, sliceHeightMm);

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

/**
 * Mounts the linearized print report off-screen, captures it with html2canvas,
 * composes multi-page A4 PDF via jspdf, and triggers download.
 * Capture libraries are loaded only on click (dynamic import).
 */
export async function renderAndDownloadGradingPdf(
  documentModel: PdfExportDocument,
  labels: Partial<PdfExportUiLabels> = {},
): Promise<void> {
  if (typeof document === "undefined") {
    throw new Error("PDF export requires a browser document");
  }

  const ui = { ...DEFAULT_LABELS, ...labels };
  const host = createOffscreenHost();
  const root = createRoot(host);

  try {
    root.render(
      createElement(GradingResultPrintReport, {
        document: documentModel,
        labels: ui,
      }),
    );

    await waitForPrintLayout();

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import("html2canvas"),
      import("jspdf"),
    ]);

    const canvas = await withTimeout(
      html2canvas(host, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        width: GRADING_PRINT_REPORT_WIDTH_PX,
        windowWidth: GRADING_PRINT_REPORT_WIDTH_PX,
      }),
      CAPTURE_TIMEOUT_MS,
      "PDF capture",
    );

    const doc = composePdfFromCanvas(
      canvas,
      jsPDF as unknown as new (opts: object) => JsPdfLike,
    );
    doc.save(formatGradingPdfFilename(documentModel.mode, documentModel.exportedAtIso));
  } finally {
    root.unmount();
    host.remove();
  }
}
