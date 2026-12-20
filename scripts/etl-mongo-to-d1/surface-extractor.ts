import type {
  D1QuestionSurfaceRow,
  D1WritingQuestionRow,
  MongoQuestionDoc,
} from './types.ts';
import {
  isPlainRecord,
  normalizeCleanText,
  sanitizeJsonValue,
  toUtcIso24Strict,
} from './utf8-nfc-escape.ts';

const DEFAULT_GUIDE_VERSION = '2026-08-16-v1';
const DEFAULT_COLLOCATIONS_VERSION = '2026-08-15-v1';

function compareBinary(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function optStr(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = normalizeCleanText(value).trim();
  return clean.length > 0 ? clean : undefined;
}

export function collectQuestionSurfaces(
  doc: MongoQuestionDoc,
  row: D1WritingQuestionRow,
  surfaceMap: Map<string, D1QuestionSurfaceRow>,
): void {
  const put = (surface: D1QuestionSurfaceRow) => {
    const key = `${surface.questionId}\0${surface.surfaceType}\0${surface.version}`;
    const prev = surfaceMap.get(key);
    if (!prev || surface.generatedAt >= prev.generatedAt) {
      surfaceMap.set(key, surface);
    }
  };

  if (isPlainRecord(doc.writingGuide) && Array.isArray(doc.writingGuide.sections)) {
    put({
      questionId: row.id,
      surfaceType: 'writing_guide',
      version: optStr(doc.writingGuide.version) ?? DEFAULT_GUIDE_VERSION,
      sourceHash: optStr(doc.writingGuide.visualContentHash) ?? row.contentHash,
      generatedAt: toUtcIso24Strict(doc.writingGuide.generatedAt, row.updatedAt),
      payloadJson: JSON.stringify({ sections: sanitizeJsonValue(doc.writingGuide.sections) }),
    });
  }

  if (isPlainRecord(doc.collocationSuggestions) && Array.isArray(doc.collocationSuggestions.groups)) {
    put({
      questionId: row.id,
      surfaceType: 'collocations',
      version: optStr(doc.collocationSuggestions.version) ?? DEFAULT_COLLOCATIONS_VERSION,
      sourceHash: optStr(doc.collocationSuggestions.visualContentHash) ?? row.contentHash,
      generatedAt: toUtcIso24Strict(doc.collocationSuggestions.generatedAt, row.updatedAt),
      payloadJson: JSON.stringify({ groups: sanitizeJsonValue(doc.collocationSuggestions.groups) }),
    });
  }

  let emittedSampleEssay = false;
  if (isPlainRecord(doc.sampleEssayFrameworks)) {
    for (const key of Object.keys(doc.sampleEssayFrameworks).sort(compareBinary)) {
      const entry = doc.sampleEssayFrameworks[key];
      const version = normalizeCleanText(key).trim();
      if (!version || !isPlainRecord(entry) || !Array.isArray(entry.sections)) continue;
      put({
        questionId: row.id,
        surfaceType: 'sample_essay',
        version,
        sourceHash: optStr(entry.sourceHash) ?? row.contentHash,
        generatedAt: toUtcIso24Strict(entry.generatedAt, row.updatedAt),
        payloadJson: JSON.stringify({ sections: sanitizeJsonValue(entry.sections) }),
      });
      emittedSampleEssay = true;
    }
  }

  if (!emittedSampleEssay && isPlainRecord(doc.sampleEssay) && Array.isArray(doc.sampleEssay.sections)) {
    put({
      questionId: row.id,
      surfaceType: 'sample_essay',
      version: 'legacy',
      sourceHash: row.contentHash,
      generatedAt: toUtcIso24Strict(doc.sampleEssay.generatedAt, row.updatedAt),
      payloadJson: JSON.stringify({ sections: sanitizeJsonValue(doc.sampleEssay.sections) }),
    });
  }
}
