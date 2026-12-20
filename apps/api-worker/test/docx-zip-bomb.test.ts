import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  DOCX_MAX_EXTRACTED_CHARS,
  DocxExtractionError,
  DocxSizeLimitError,
  extractDocxFromStream,
} from '../src/extraction/docx-stream-extractor';

function bytesToChunkedStream(bytes: Uint8Array, chunkSize = 4096): ReadableStream<Uint8Array> {
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.byteLength) {
        controller.close();
        return;
      }
      const end = Math.min(offset + chunkSize, bytes.byteLength);
      controller.enqueue(bytes.subarray(offset, end));
      offset = end;
    },
  });
}

describe('docx-stream-extractor (fflate streaming <= 2 MB)', () => {
  it('extracts plain text from word/document.xml, decodes XML entities, and skips word/media/*', async () => {
    const documentXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
      '<w:body>',
      '<w:p><w:r><w:t>Education &amp; technology shape modern society.</w:t></w:r></w:p>',
      '<w:p><w:r><w:t>Line A</w:t><w:br/><w:t>Line B &lt;7.5&gt; &apos;quoted&apos; &#x21;</w:t></w:r></w:p>',
      '</w:body>',
      '</w:document>',
    ].join('');

    // Large 4 MB media entry that MUST be ignored without inflating.
    const fakeMedia = new Uint8Array(4 * 1024 * 1024);
    fakeMedia.fill(0x5a);

    const zipped = zipSync(
      {
        '[Content_Types].xml': strToU8('<Types/>'),
        'word/media/image1.png': fakeMedia,
        'word/document.xml': strToU8(documentXml),
      },
      { level: 6 },
    );

    const extracted = await extractDocxFromStream(bytesToChunkedStream(zipped, 2048));
    expect(extracted).toBe(
      "Education & technology shape modern society.\nLine A\nLine B <7.5> 'quoted' !",
    );
  });

  it('caps extracted text at 8000 characters', async () => {
    const longText = 'word '.repeat(2500); // 12,500 chars
    const xml = `<w:document><w:body><w:p><w:r><w:t>${longText}</w:t></w:r></w:p></w:body></w:document>`;
    const zipped = zipSync({ 'word/document.xml': strToU8(xml) });

    const extracted = await extractDocxFromStream(bytesToChunkedStream(zipped));
    expect(extracted.length).toBeLessThanOrEqual(DOCX_MAX_EXTRACTED_CHARS);
    expect(extracted.length).toBeGreaterThan(7900);
  });

  it('aborts IMMEDIATELY with 413 DocxSizeLimitError on a real compressed ZIP bomb (> 2 MB decompressed)', async () => {
    // 25 MB of repetitive text compresses to ~25 KB (classic 1000:1 ZIP bomb).
    const bombSize = 25 * 1024 * 1024;
    const bombBytes = new Uint8Array(bombSize);
    bombBytes.fill(0x41); // 'A'

    const zippedBomb = zipSync({ 'word/document.xml': bombBytes }, { level: 9 });
    expect(zippedBomb.byteLength).toBeLessThan(100 * 1024);

    let err: unknown;
    try {
      await extractDocxFromStream(bytesToChunkedStream(zippedBomb, 1024));
    } catch (caught) {
      err = caught;
    }

    expect(err).toBeInstanceOf(DocxSizeLimitError);
    expect((err as DocxSizeLimitError).statusCode).toBe(413);
  });

  it('aborts with 413 when compressed input exceeds maxCompressedBytes', async () => {
    const payload = new Uint8Array(2048);
    payload.fill(0x42);
    const zipped = zipSync({ 'word/document.xml': payload }, { level: 0 });

    await expect(
      extractDocxFromStream(bytesToChunkedStream(zipped, 256), { maxCompressedBytes: 512 }),
    ).rejects.toMatchObject({ name: 'DocxSizeLimitError', statusCode: 413 });
  });

  it('throws 422 DocxExtractionError when document.xml has no text', async () => {
    const emptyXml = '<w:document><w:body><w:p><w:r><w:t>   </w:t></w:r></w:p></w:body></w:document>';
    const zipped = zipSync({ 'word/document.xml': strToU8(emptyXml) });

    await expect(extractDocxFromStream(bytesToChunkedStream(zipped))).rejects.toThrow(
      DocxExtractionError,
    );
  });
});
