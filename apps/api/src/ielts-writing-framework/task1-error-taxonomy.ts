import type { ErrorSeverity, InlineErrorCriterion } from '@writebuddy/contracts';

/**
 * Severity rank: critical (0) > major (1) > minor (2) > low (3).
 * Used for ordering and comparison during deduplication.
 */
export const ERROR_SEVERITY_RANK: Record<ErrorSeverity, number> = {
  critical: 0,
  major: 1,
  minor: 2,
  low: 3,
};

export interface Task1ErrorTaxonomyEntry {
  /** Unique error type code in SCREAMING_SNAKE_CASE */
  code: string;
  /** Maps to one of the 4 IELTS criteria */
  criterion: InlineErrorCriterion;
  /** Default severity for this error type */
  defaultSeverity: ErrorSeverity;
  /** Band descriptor anchor supporting this error classification */
  descriptorAnchor: string;
  /** Vietnamese label for UI display */
  viLabel: string;
}

/**
 * Task 1 error taxonomy: hardcoded error types covering all 4 criteria.
 * Includes OTHER as the escape hatch with LOW severity.
 */
export const TASK1_ERROR_TAXONOMY: readonly Task1ErrorTaxonomyEntry[] = [
  // Grammatical Range errors
  {
    code: 'SVA',
    criterion: 'grammaticalRange',
    defaultSeverity: 'critical',
    descriptorAnchor: 'Band 6: "makes some errors in grammar and punctuation but they rarely reduce communication"',
    viLabel: 'Lỗi chủ-động từ',
  },
  {
    code: 'TENSE',
    criterion: 'grammaticalRange',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 7: "has good control of grammar and punctuation but may make a few errors"',
    viLabel: 'Lỗi thì động từ',
  },
  {
    code: 'ARTICLE',
    criterion: 'grammaticalRange',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 6: "makes some errors in grammar and punctuation but they rarely reduce communication"',
    viLabel: 'Lỗi mạo từ',
  },
  {
    code: 'PREPOSITION',
    criterion: 'grammaticalRange',
    defaultSeverity: 'minor',
    descriptorAnchor: 'Band 7: "has good control of grammar and punctuation but may make a few errors"',
    viLabel: 'Lỗi giới từ',
  },
  {
    code: 'WORD_ORDER',
    criterion: 'grammaticalRange',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 6: "makes some errors in grammar and punctuation but they rarely reduce communication"',
    viLabel: 'Lỗi trật tự từ',
  },
  {
    // Faulty comparative/superlative and preference structures — the central
    // Task 1 skill for data descriptions ("prefer/rather X to Y", "X times as
    // many as", "compared with", "the same as"). Without this code such errors
    // fall into OTHER (low) and are under-penalised versus real examiner marking.
    code: 'COMPARISON_STRUCTURE',
    criterion: 'grammaticalRange',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 6: "makes some errors in grammar and punctuation but they rarely reduce communication"',
    viLabel: 'Lỗi cấu trúc so sánh',
  },
  // Lexical Resource errors
  {
    code: 'SPELLING',
    criterion: 'lexicalResource',
    defaultSeverity: 'minor',
    descriptorAnchor: 'Band 7: "may produce occasional errors in word choice, spelling and/or word formation"',
    viLabel: 'Lỗi chính tả',
  },
  {
    code: 'WORD_FORM',
    criterion: 'lexicalResource',
    defaultSeverity: 'minor',
    descriptorAnchor: 'Band 6: "makes some errors in spelling and/or word formation, but they do not impede communication"',
    viLabel: 'Lỗi hình thức từ',
  },
  {
    code: 'WORD_CHOICE',
    criterion: 'lexicalResource',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 6: "attempts to use less common vocabulary but with some inaccuracy"',
    viLabel: 'Lỗi lựa chọn từ',
  },
  {
    code: 'COLLOCATION',
    criterion: 'lexicalResource',
    defaultSeverity: 'minor',
    descriptorAnchor: 'Band 8: "may be occasional inaccuracies in word choice and collocation"',
    viLabel: 'Lỗi cụm từ',
  },
  // Coherence & Cohesion errors
  {
    code: 'COHESIVE_DEVICE',
    criterion: 'coherenceCohesion',
    defaultSeverity: 'minor',
    descriptorAnchor: 'Band 6: "uses cohesive devices effectively, but cohesion within and/or between sentences may be faulty or mechanical"',
    viLabel: 'Lỗi phương tiện liên kết',
  },
  {
    code: 'REFERENCING',
    criterion: 'coherenceCohesion',
    defaultSeverity: 'minor',
    descriptorAnchor: 'Band 6: "may not always use referencing clearly or appropriately"',
    viLabel: 'Lỗi thay thế từ',
  },
  {
    code: 'PARAGRAPHING',
    criterion: 'coherenceCohesion',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 6: "arranges information and ideas coherently and there is a clear overall progression"',
    viLabel: 'Lỗi phân đoạn',
  },
  // Task Response errors
  {
    code: 'MISSING_OVERVIEW',
    criterion: 'taskResponse',
    defaultSeverity: 'critical',
    descriptorAnchor: 'Band 6: "presents an overview with information appropriately selected"',
    viLabel: 'Thiếu tổng quan',
  },
  {
    code: 'NO_KEY_FEATURE',
    criterion: 'taskResponse',
    defaultSeverity: 'critical',
    descriptorAnchor: 'Band 6: "presents and adequately highlights key features/bullet points"',
    viLabel: 'Thiếu tính năng chính',
  },
  {
    code: 'DATA_INACCURACY',
    criterion: 'taskResponse',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 6: "details may be irrelevant, inappropriate or inaccurate"',
    viLabel: 'Dữ liệu không chính xác',
  },
  // Escape hatch
  {
    code: 'OTHER',
    criterion: 'grammaticalRange',
    defaultSeverity: 'low',
    descriptorAnchor: 'Band 4: "some structures are accurate but errors predominate"',
    viLabel: 'Lỗi khác',
  },
];

/**
 * Lookup table: errorType code -> taxonomy entry.
 */
const taxonomyMap = new Map(TASK1_ERROR_TAXONOMY.map((entry) => [entry.code, entry]));

/**
 * Derive the criterion for a given error type code.
 * Returns the mapped criterion or null if errorType is undefined or unknown.
 */
export function deriveErrorCriterion(errorType: string | undefined): InlineErrorCriterion | null {
  if (errorType === undefined) return null;
  const entry = taxonomyMap.get(errorType);
  return entry?.criterion ?? null;
}

/**
 * Get the default severity for a given error type code.
 * Returns the default severity or null if errorType is undefined or unknown.
 */
export function getDefaultSeverity(errorType: string | undefined): ErrorSeverity | null {
  if (errorType === undefined) return null;
  const entry = taxonomyMap.get(errorType);
  return entry?.defaultSeverity ?? null;
}
