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

function patchZipUncompressedSize(zipBytes: Uint8Array, forgedSize: number): Uint8Array {
  const copy = new Uint8Array(zipBytes);
  const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
  // Local file header (PK\x03\x04): uncompressed size sits at offset +22 (uint32 LE).
  if (view.getUint32(0, true) === 0x04034b50) {
    view.setUint32(22, forgedSize, true);
  }
  // Central directory header (PK\x01\x02): uncompressed size sits at offset +24 (uint32 LE).
  for (let i = 0; i <= copy.byteLength - 28; i += 1) {
    if (view.getUint32(i, true) === 0x02014b50) {
      view.setUint32(i + 24, forgedSize, true);
    }
  }
  return copy;
}

describe('docx-stream-extractor (fflate streaming <= 2 MB)', () => {
  it('extracts plain text from word/document.xml, decodes XML entities, and skips word/media/*', async () => {
    const documentXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>',
      '<w:p><w:r><w:t>Education &amp; technology shape modern society.</w:t></w:r></w:p>',
      '<w:p><w:r><w:t>Line A</w:t><w:br/><w:t>Line B &lt;7.5&gt; &apos;quoted&apos; &#x21;</w:t></w:r></w:p>',
      '</w:body></w:document>',
    ].join('');

    const fakeMedia = new Uint8Array(4 * 1024 * 1024).fill(0x5a);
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
    const longText = 'word '.repeat(2500);
    const xml = `<w:document><w:body><w:p><w:r><w:t>${longText}</w:t></w:r></w:p></w:body></w:document>`;
    const zipped = zipSync({ 'word/document.xml': strToU8(xml) });

    const extracted = await extractDocxFromStream(bytesToChunkedStream(zipped));
    expect(extracted.length).toBeLessThanOrEqual(DOCX_MAX_EXTRACTED_CHARS);
    expect(extracted.length).toBeGreaterThan(7900);
  });

  it('aborts on a real compressed ZIP bomb (> 2 MB decompressed) with 413', async () => {
    const bombBytes = new Uint8Array(25 * 1024 * 1024).fill(0x41);
    const zippedBomb = zipSync({ 'word/document.xml': bombBytes }, { level: 9 });
    expect(zippedBomb.byteLength).toBeLessThan(100 * 1024);

    await expect(
      extractDocxFromStream(bytesToChunkedStream(zippedBomb, 1024)),
    ).rejects.toMatchObject({ name: 'DocxSizeLimitError', statusCode: 413 });
  });

  it('P0-1: aborts forged-header ZIP bomb (originalSize=100 in single 64 KB chunk) with bounded inflation', async () => {
    const bombBytes = new Uint8Array(25 * 1024 * 1024).fill(0x41);
    const zippedBomb = zipSync({ 'word/document.xml': bombBytes }, { level: 9 });
    const forgedBomb = patchZipUncompressedSize(zippedBomb, 100);
    expect(forgedBomb.byteLength).toBeLessThan(65_536);

    let maxChunkBytes = 0;
    let peakTotalBytes = 0;
    let caught: unknown;
    try {
      await extractDocxFromStream(bytesToChunkedStream(forgedBomb, 65_536), {
        onDecompressedChunk: (chunkBytes, totalBytes) => {
          maxChunkBytes = Math.max(maxChunkBytes, chunkBytes);
          peakTotalBytes = Math.max(peakTotalBytes, totalBytes);
        },
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(DocxSizeLimitError);
    expect((caught as DocxSizeLimitError).statusCode).toBe(413);
    // 1024-byte subchunk * max DEFLATE 1032:1 => each inflated chunk stays well below 2.5 MB (never 25 MB).
    expect(maxChunkBytes).toBeGreaterThan(0);
    expect(maxChunkBytes).toBeLessThan(2.5 * 1024 * 1024);
    expect(peakTotalBytes).toBeLessThan(3.5 * 1024 * 1024);
  });

  it('aborts with 413 when compressed input exceeds maxCompressedBytes', async () => {
    const payload = new Uint8Array(2048).fill(0x42);
    const zipped = zipSync({ 'word/document.xml': payload }, { level: 0 });

    await expect(
      extractDocxFromStream(bytesToChunkedStream(zipped, 256), { maxCompressedBytes: 512 }),
    ).rejects.toMatchObject({ name: 'DocxSizeLimitError', statusCode: 413 });
  });

  it('throws 422 DocxExtractionError when document.xml is empty, missing, or ZIP bytes are corrupted', async () => {
    const emptyXml = '<w:document><w:body><w:p><w:r><w:t>   </w:t></w:r></w:p></w:body></w:document>';
    await expect(
      extractDocxFromStream(bytesToChunkedStream(zipSync({ 'word/document.xml': strToU8(emptyXml) }))),
    ).rejects.toMatchObject({ name: 'DocxExtractionError', statusCode: 422 });

    const missingDocXml = zipSync({ '[Content_Types].xml': strToU8('<Types/>') });
    await expect(
      extractDocxFromStream(bytesToChunkedStream(missingDocXml)),
    ).rejects.toMatchObject({ name: 'DocxExtractionError', statusCode: 422 });

    const garbageBytes = strToU8('not-a-valid-zip-archive-at-all');
    await expect(
      extractDocxFromStream(bytesToChunkedStream(garbageBytes)),
    ).rejects.toBeInstanceOf(DocxExtractionError);

    // Corrupt DEFLATE payload immediately after local file header (30 + 'word/document.xml'.length = 47).
    const valid = zipSync(
      { 'word/document.xml': strToU8(`<w:document>${'hello world essay '.repeat(20)}</w:document>`) },
      { level: 6 },
    );
    const corrupted = new Uint8Array(valid);
    for (let i = 47; i < 65; i += 1) corrupted[i] ^= 0xff;
    await expect(
      extractDocxFromStream(bytesToChunkedStream(corrupted)),
    ).rejects.toMatchObject({ name: 'DocxExtractionError', statusCode: 422 });
  });
});
