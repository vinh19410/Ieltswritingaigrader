import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate';

export const DOCX_MAX_COMPRESSED_BYTES = 10_485_760; // 10 MB
export const DOCX_MAX_DECOMPRESSED_BYTES = 2 * 1024 * 1024; // 2 MB
export const DOCX_MAX_EXTRACTED_CHARS = 8_000;

const DOCUMENT_XML_PATH = 'word/document.xml';

export class DocxSizeLimitError extends Error {
  readonly statusCode = 413 as const;

  constructor(message = 'DOCX exceeds the 2 MB decompressed safety limit') {
    super(message);
    this.name = 'DocxSizeLimitError';
  }
}

export class DocxExtractionError extends Error {
  readonly statusCode = 422 as const;

  constructor(message: string) {
    super(message);
    this.name = 'DocxExtractionError';
  }
}

const NAMED_XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeXmlEntities(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_XML_ENTITIES[entity] ?? match;
  });
}

function extractPlainTextFromDocumentXml(xml: string): string {
  const withBreaks = xml
    .replace(/<\/w:p\s*>/gi, '\n')
    .replace(/<w:(?:br|cr)\b[^>]*\/?>/gi, '\n')
    .replace(/<w:tab\b[^>]*\/?>/gi, '\t');

  const withoutTags = withBreaks.replace(/<[^>]+>/g, '');
  const decoded = decodeXmlEntities(withoutTags);

  return decoded
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Streams a DOCX archive through `fflate.Unzip` (`UnzipInflate` + `UnzipPassThrough`),
 * inflating ONLY `word/document.xml` (ignoring `word/media/*` and all other entries).
 * Aborts immediately with `DocxSizeLimitError` (413) if compressed input > 10 MB or
 * decompressed bytes > 2 MB — preventing ZIP-bomb OOM in 128 MB Workers.
 */
export async function extractDocxFromStream(
  stream: ReadableStream<Uint8Array>,
  options: {
    maxCompressedBytes?: number;
    maxDecompressedBytes?: number;
    maxChars?: number;
  } = {},
): Promise<string> {
  const maxCompressed = options.maxCompressedBytes ?? DOCX_MAX_COMPRESSED_BYTES;
  const maxDecompressed = options.maxDecompressedBytes ?? DOCX_MAX_DECOMPRESSED_BYTES;
  const maxChars = options.maxChars ?? DOCX_MAX_EXTRACTED_CHARS;

  let foundDocumentXml = false;
  let decompressedBytes = 0;
  let compressedBytes = 0;
  let abortError: Error | null = null;
  const decoder = new TextDecoder('utf-8');
  const xmlParts: string[] = [];

  const unzip = new Unzip((file) => {
    if (abortError) return;
    if (file.name !== DOCUMENT_XML_PATH) {
      // Ignore word/media/* and all non-document entries without calling file.start().
      return;
    }
    foundDocumentXml = true;

    if (typeof file.originalSize === 'number' && file.originalSize > maxDecompressed) {
      abortError = new DocxSizeLimitError(
        `DOCX word/document.xml declared size (${file.originalSize} bytes) exceeds ${maxDecompressed} bytes`,
      );
      return;
    }

    file.ondata = (err, chunk, final) => {
      if (abortError) return;
      if (err) {
        abortError = new DocxExtractionError('Corrupted DOCX archive');
        file.terminate();
        return;
      }

      decompressedBytes += chunk.byteLength;
      if (decompressedBytes > maxDecompressed) {
        abortError = new DocxSizeLimitError(
          `DOCX decompressed stream exceeded ${maxDecompressed} bytes`,
        );
        file.terminate();
        return;
      }

      if (chunk.byteLength > 0) {
        xmlParts.push(decoder.decode(chunk, { stream: !final }));
      } else if (final) {
        const trailing = decoder.decode();
        if (trailing) xmlParts.push(trailing);
      }
    };

    file.start();
  });

  unzip.register(UnzipInflate);
  unzip.register(UnzipPassThrough);

  const reader = stream.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      compressedBytes += value.byteLength;
      if (compressedBytes > maxCompressed) {
        abortError = new DocxSizeLimitError(
          `DOCX compressed size exceeded ${maxCompressed} bytes`,
        );
        await reader.cancel();
        throw abortError;
      }

      try {
        unzip.push(value, false);
      } catch (err) {
        await reader.cancel();
        if (abortError) throw abortError;
        throw new DocxExtractionError(
          err instanceof Error ? err.message : 'Invalid DOCX archive',
        );
      }

      if (abortError) {
        await reader.cancel();
        throw abortError;
      }
    }

    try {
      unzip.push(new Uint8Array(0), true);
    } catch (err) {
      if (abortError) throw abortError;
      throw new DocxExtractionError(
        err instanceof Error ? err.message : 'Invalid DOCX archive',
      );
    }

    if (abortError) throw abortError;
  } finally {
    reader.releaseLock();
  }

  if (!foundDocumentXml) {
    throw new DocxExtractionError('DOCX archive does not contain word/document.xml');
  }

  const text = extractPlainTextFromDocumentXml(xmlParts.join('')).slice(0, maxChars).trim();
  if (!text) {
    throw new DocxExtractionError('No text could be extracted');
  }

  return text;
}
