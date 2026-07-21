import type { PdfExportDocument, PdfExportTaskSection } from "./grading-result-pdf-export-model";

const FONT_URL = "/fonts/NotoSans-Regular.ttf";
const FONT_VFS_NAME = "NotoSans-Regular.ttf";
const FONT_FAMILY = "NotoSans";

export type PdfExportUiLabels = {
  overall: string;
  strengths: string;
  improvements: string;
  suggestions: string;
  commonErrors: string;
  correction: string;
  essay: string;
  improvedEssay: string;
  strengthsSummary: string;
  prompt: string;
  wordCount: string;
  task1: string;
  task2: string;
  unavailable: string;
};

const DEFAULT_LABELS: PdfExportUiLabels = {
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

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function loadUnicodeFont(doc: {
  addFileToVFS: (filename: string, filecontent: string) => void;
  addFont: (postScriptName: string, id: string, fontStyle: string) => void;
  setFont: (fontName: string, fontStyle?: string) => void;
}): Promise<void> {
  const response = await fetch(FONT_URL);
  if (!response.ok) {
    throw new Error(`Failed to load PDF font (${response.status})`);
  }
  const base64 = arrayBufferToBase64(await response.arrayBuffer());
  doc.addFileToVFS(FONT_VFS_NAME, base64);
  doc.addFont(FONT_VFS_NAME, FONT_FAMILY, "normal");
  doc.setFont(FONT_FAMILY, "normal");
}

function formatFilename(mode: PdfExportDocument["mode"], exportedAtIso: string): string {
  const stamp = exportedAtIso.replace(/[:.]/g, "-").slice(0, 16);
  return `writebuddy-grading-${mode}-${stamp}.pdf`;
}

type JsPdfLike = {
  internal: { pageSize: { getWidth: () => number; getHeight: () => number } };
  setFont: (fontName: string, fontStyle?: string) => void;
  setFontSize: (size: number) => void;
  text: (text: string | string[], x: number, y: number) => void;
  splitTextToSize: (text: string, maxWidth: number) => string[];
  addPage: () => void;
  save: (filename: string) => void;
  addFileToVFS: (filename: string, filecontent: string) => void;
  addFont: (postScriptName: string, id: string, fontStyle: string) => void;
};

function createWriter(doc: JsPdfLike) {
  const margin = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      doc.setFont(FONT_FAMILY, "normal");
      y = margin;
    }
  };

  const writeLines = (lines: string[], size: number, gap = 1.2) => {
    doc.setFontSize(size);
    const lineHeight = size * 0.45;
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      doc.text(line, margin, y);
      y += lineHeight;
    }
    y += gap;
  };

  const writeText = (text: string, size = 10) => {
    const lines = doc.splitTextToSize(text, maxWidth);
    writeLines(lines, size);
  };

  const writeHeading = (text: string, size = 14) => {
    y += 2;
    writeText(text, size);
  };

  return { writeText, writeHeading, ensureSpace, finishY: () => y };
}

function writeTaskSection(
  writer: ReturnType<typeof createWriter>,
  section: PdfExportTaskSection,
  labels: PdfExportUiLabels,
) {
  writer.writeHeading(section.taskLabel, 13);

  if (section.unavailable) {
    writer.writeText(`${labels.unavailable}: ${section.unavailableReason ?? ""}`, 10);
    return;
  }

  if (section.overallBand != null) {
    writer.writeText(`${labels.overall}: ${section.overallBand.toFixed(1)}`, 11);
  }
  if (section.questionTitle) {
    writer.writeText(section.questionTitle, 11);
  }
  if (section.questionType) {
    writer.writeText(section.questionType, 9);
  }
  if (section.prompt) {
    writer.writeText(`${labels.prompt}: ${section.prompt}`, 9);
  }
  if (section.wordCount != null) {
    writer.writeText(`${labels.wordCount}: ${section.wordCount}`, 9);
  }
  if (section.wordCountWarning) {
    writer.writeText(section.wordCountWarning, 9);
  }

  for (const criterion of section.criteria) {
    writer.writeHeading(`${criterion.label} — ${criterion.band.toFixed(1)}`, 11);
    if (criterion.description) writer.writeText(criterion.description, 9);
    if (criterion.strengths.length) {
      writer.writeText(`${labels.strengths}:`, 9);
      for (const item of criterion.strengths) writer.writeText(`• ${item}`, 9);
    }
    if (criterion.weaknesses.length) {
      writer.writeText(`${labels.improvements}:`, 9);
      for (const item of criterion.weaknesses) writer.writeText(`• ${item}`, 9);
    }
    if (criterion.suggestions.length) {
      writer.writeText(`${labels.suggestions}:`, 9);
      for (const item of criterion.suggestions) writer.writeText(`• ${item}`, 9);
    }
  }

  if (section.strengthsSummary?.length) {
    writer.writeHeading(labels.strengthsSummary, 11);
    for (const item of section.strengthsSummary) writer.writeText(`• ${item}`, 9);
  }

  if (section.essay) {
    writer.writeHeading(labels.essay, 11);
    writer.writeText(section.essay, 9);
  }

  if (section.topErrors.length) {
    writer.writeHeading(labels.commonErrors, 11);
    for (const err of section.topErrors) {
      writer.writeText(`[${err.category}] ${err.text}`, 9);
      writer.writeText(`${labels.correction}: ${err.correction}`, 9);
      if (err.explanation) writer.writeText(err.explanation, 8);
    }
  }

  if (section.improvedEssay) {
    writer.writeHeading(labels.improvedEssay, 11);
    writer.writeText(section.improvedEssay, 9);
  }
}

/** Dynamically imports jspdf, embeds Unicode font, and downloads the PDF. */
export async function renderAndDownloadGradingPdf(
  documentModel: PdfExportDocument,
  labels: Partial<PdfExportUiLabels> = {},
): Promise<void> {
  const ui = { ...DEFAULT_LABELS, ...labels };
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" }) as unknown as JsPdfLike;

  await loadUnicodeFont(doc);
  const writer = createWriter(doc);

  writer.writeHeading(`${documentModel.brand} — ${documentModel.title}`, 16);
  writer.writeText(new Date(documentModel.exportedAtIso).toLocaleString(), 9);
  writer.writeText(`Mode: ${documentModel.mode === "full-test" ? "Full Test" : "Single"}`, 9);

  if (documentModel.mode === "full-test") {
    if (documentModel.overallBand != null) {
      writer.writeHeading(`${ui.overall}: ${documentModel.overallBand.toFixed(1)}`, 13);
    }
    if (documentModel.overallNote) writer.writeText(documentModel.overallNote, 8);
    if (documentModel.task1Band != null) {
      writer.writeText(`${ui.task1}: ${Number(documentModel.task1Band).toFixed(1)}`, 10);
    }
    if (documentModel.task2Band != null) {
      writer.writeText(`${ui.task2}: ${Number(documentModel.task2Band).toFixed(1)}`, 10);
    }
  } else if (documentModel.overallBand != null) {
    writer.writeHeading(`${ui.overall}: ${documentModel.overallBand.toFixed(1)}`, 13);
  }

  for (const section of documentModel.sections) {
    writeTaskSection(writer, section, ui);
  }

  writer.writeText(documentModel.disclaimer, 8);
  doc.save(formatFilename(documentModel.mode, documentModel.exportedAtIso));
}
