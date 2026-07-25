import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { test } from 'node:test';
import type { PdfExportDocument } from '@writebuddy/contracts';
import { isPdfBuffer, renderGradingPdfBytes } from './grading-pdf-renderer';
import { sampleGradingPdfDocument } from './grading-pdf-sample-document';

const VIETNAMESE_NOTE = 'Bài viết đã đáp ứng yêu cầu đề bài, cần cải thiện độ chính xác ngữ pháp.';

function withVietnameseNote(): PdfExportDocument {
  return { ...sampleGradingPdfDocument, overallNote: VIETNAMESE_NOTE };
}

/**
 * Text is stored as glyph ids, so the readable string only survives through the ToUnicode CMap.
 * Inflating every Flate stream and searching for the codepoints proves a reader can copy the
 * Vietnamese text back out rather than getting blanks.
 */
function inflateAllStreams(pdf: Buffer): string {
  const chunks: string[] = [];
  let cursor = 0;
  for (;;) {
    const start = pdf.indexOf('stream', cursor);
    if (start === -1) break;
    const end = pdf.indexOf('endstream', start);
    if (end === -1) break;
    let bodyStart = start + 'stream'.length;
    if (pdf[bodyStart] === 0x0d) bodyStart += 1;
    if (pdf[bodyStart] === 0x0a) bodyStart += 1;
    try {
      chunks.push(inflateSync(pdf.subarray(bodyStart, end)).toString('latin1'));
    } catch {
      // Not every stream is Flate-compressed; font programs and raw streams are skipped.
    }
    cursor = end + 'endstream'.length;
  }
  return chunks.join('\n');
}

test('renders a valid PDF document', async () => {
  const bytes = await renderGradingPdfBytes(sampleGradingPdfDocument);

  assert.ok(isPdfBuffer(bytes), 'expected a %PDF- header');
  assert.ok(bytes.byteLength > 1000, `expected a non-trivial PDF, got ${bytes.byteLength} bytes`);
});

test('embeds the Unicode font instead of falling back to a WinAnsi base font', async () => {
  const bytes = await renderGradingPdfBytes(withVietnameseNote());

  assert.match(bytes.toString('latin1'), /NotoSans/);
});

test('keeps Vietnamese diacritics recoverable from the rendered PDF', async () => {
  const bytes = await renderGradingPdfBytes(withVietnameseNote());
  const inflated = inflateAllStreams(bytes).toLowerCase();

  // ứ U+1EE9, ữ U+1EEF, ế U+1EBF, đ U+0111 — all absent from the WinAnsi base fonts.
  for (const codepoint of ['1ee9', '1eef', '1ebf', '0111']) {
    assert.ok(
      inflated.includes(`<${codepoint}>`),
      `expected codepoint U+${codepoint.toUpperCase()} in the ToUnicode map`,
    );
  }
});

test('rejects a buffer that is not a PDF', () => {
  assert.equal(isPdfBuffer(Buffer.from('<html></html>')), false);
});
