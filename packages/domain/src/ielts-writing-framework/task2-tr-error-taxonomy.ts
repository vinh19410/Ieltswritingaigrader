import { TASK2_TR_ERROR_TYPES, type ErrorSeverity, type InlineErrorCriterion } from '@writebuddy/contracts';

export interface Task2TrErrorTaxonomyEntry {
  /** Unique error type code in SCREAMING_SNAKE_CASE */
  code: string;
  /** Always 'taskResponse' — the only structured Task 2 criterion */
  criterion: InlineErrorCriterion;
  /** Default severity for this error type */
  defaultSeverity: ErrorSeverity;
  /** Band descriptor anchor supporting this error classification */
  descriptorAnchor: string;
  /** Vietnamese label for UI display */
  viLabel: string;
}

/**
 * Task 2 Task Response error taxonomy. Task 2 keeps CC/LR/GRA errors free-text
 * on purpose; only the criterion with a taxonomy is structured, so this list
 * covers exactly the taskResponse criterion. Code membership mirrors
 * TASK2_TR_ERROR_TYPES in @writebuddy/contracts (enforcement source of truth);
 * the sync test in task2-tr-error-taxonomy.test.ts fails when the two lists
 * drift.
 *
 * All descriptor anchors are verbatim quotes from the official May 2023 IELTS
 * Writing Task 2 band descriptors (ielts.org PDF).
 */
export const TASK2_TR_ERROR_CODES: readonly Task2TrErrorTaxonomyEntry[] = [
  {
    // Cap <= 5 (Band 5 negative feature), key areas (whole-response: parts of
    // the prompt left unaddressed), exact anchor.
    code: 'PARTIAL_ADDRESS',
    criterion: 'taskResponse',
    defaultSeverity: 'critical',
    descriptorAnchor: 'Band 5: "The main parts of the prompt are incompletely addressed"',
    viLabel: 'Trả lời thiếu phần của đề',
  },
  {
    // Cap <= 5, key areas (mishandling the question type skews the whole
    // response format), exact anchor.
    code: 'QUESTION_TYPE_MISMATCH',
    criterion: 'taskResponse',
    defaultSeverity: 'critical',
    descriptorAnchor: 'Band 5: "The format may be inappropriate in places"',
    viLabel: 'Xử lý sai loại câu hỏi',
  },
  {
    // An unidentifiable or contradictory position caps at <= 5 (key areas)
    // while merely unclear conclusions cap at <= 6; major is the balanced
    // default and the model may raise it to critical when the position flips.
    code: 'POSITION_UNCLEAR',
    criterion: 'taskResponse',
    defaultSeverity: 'major',
    descriptorAnchor:
      'Band 6: "the conclusions drawn may be unclear, unjustified or repetitive"',
    viLabel: 'Lập trường không rõ ràng',
  },
  {
    // Cap <= 6 (Band 6 negative feature), key areas, exact anchor.
    code: 'UNDERDEVELOPED_IDEA',
    criterion: 'taskResponse',
    defaultSeverity: 'major',
    descriptorAnchor:
      'Band 6: "Main ideas are relevant, but some may be insufficiently developed"',
    viLabel: 'Ý tưởng chưa được phát triển',
  },
  {
    // Cap <= 6 (Band 6 negative feature), key areas, exact anchor.
    code: 'UNSUPPORTED_CLAIM',
    criterion: 'taskResponse',
    defaultSeverity: 'major',
    descriptorAnchor:
      'Band 6: "supporting arguments and evidence may be less relevant or inadequate"',
    viLabel: 'Luận điểm thiếu dẫn chứng',
  },
  {
    // Cap <= 5 (Band 5 negative feature), key areas, exact anchor.
    code: 'IRRELEVANT_CONTENT',
    criterion: 'taskResponse',
    defaultSeverity: 'major',
    descriptorAnchor: 'Band 5: "there may be irrelevant detail"',
    viLabel: 'Nội dung không liên quan',
  },
  {
    // The descriptor only limits this flaw at band 7 — a lone tendency to
    // over-generalise must never cap a response below 7, so its default
    // severity is the mildest non-escape-hatch level.
    code: 'OVERGENERALIZATION',
    criterion: 'taskResponse',
    defaultSeverity: 'minor',
    descriptorAnchor: 'Band 7: "there may be a tendency to over-generalise"',
    viLabel: 'Khái quát hóa quá mức',
  },
  {
    // Escape hatch mirroring Task 1's OTHER: prevents two failure modes —
    // force-fitting a genuine taskResponse flaw into a wrong code, or
    // relabelling it under CC/LR/GRA (where errors stay free-text) to dodge
    // the structured enforcement and lose the TR signal.
    code: 'OTHER_TR',
    criterion: 'taskResponse',
    defaultSeverity: 'low',
    descriptorAnchor: 'Band 4: "the answer is tangential"',
    viLabel: 'Lỗi Task Response khác',
  },
];

const taxonomyMap = new Map(TASK2_TR_ERROR_CODES.map((entry) => [entry.code, entry]));

/**
 * Derive the criterion for a Task 2 TR error type code.
 * Returns 'taskResponse' for known TR codes, null otherwise.
 */
export function deriveTask2TrErrorCriterion(errorType: string | undefined): InlineErrorCriterion | null {
  if (errorType === undefined) return null;
  return taxonomyMap.has(errorType) ? 'taskResponse' : null;
}

/**
 * Get the default severity for a Task 2 TR error type code.
 * Returns the default severity or null if errorType is undefined or unknown.
 */
export function getTask2TrDefaultSeverity(errorType: string | undefined): ErrorSeverity | null {
  if (errorType === undefined) return null;
  return taxonomyMap.get(errorType)?.defaultSeverity ?? null;
}
