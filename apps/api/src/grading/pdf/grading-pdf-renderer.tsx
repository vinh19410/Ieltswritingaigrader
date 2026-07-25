import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Font, pdf } from '@react-pdf/renderer';
import type { PdfExportDocument } from '@writebuddy/contracts';
import { GradingPdfDocument, REPORT_FONT_FAMILY } from './grading-pdf-template';

const FONT_FILE_NAME = 'NotoSans-Regular.ttf';

let fontRegistered = false;

/**
 * Resolves the font next to the compiled module so it works from both `src` (tsx) and `dist`
 * (nest build copies the asset alongside the emitted JS).
 */
function resolveFontPath(): string {
  const bundled = join(__dirname, 'assets', FONT_FILE_NAME);
  if (!existsSync(bundled)) {
    throw new Error(
      `Grading PDF font missing at ${bundled}. The build must copy grading/pdf/assets/*.ttf into dist.`,
    );
  }
  return bundled;
}

/**
 * The built-in PDF fonts are WinAnsi-only, so Vietnamese feedback would render as blanks. Every
 * text style in the template points at this Unicode face instead.
 */
function registerReportFont(): void {
  if (fontRegistered) return;
  Font.register({ family: REPORT_FONT_FAMILY, src: resolveFontPath() });
  fontRegistered = true;
}

export async function renderGradingPdfBytes(document: PdfExportDocument): Promise<Buffer> {
  registerReportFont();
  const blob = await pdf(<GradingPdfDocument document={document} />).toBlob();
  return Buffer.from(await blob.arrayBuffer());
}

export function isPdfBuffer(bytes: Buffer): boolean {
  return bytes.subarray(0, 5).toString('latin1') === '%PDF-';
}
