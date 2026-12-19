import type { GrammarError, ErrorSeverity, GrammarErrorExample } from '@writebuddy/contracts';
import {
  ERROR_SEVERITY_RANK,
  deriveErrorCriterion,
  getDefaultSeverity,
} from '../ielts-writing-framework/task1-error-taxonomy.js';
import {
  deriveTask2TrErrorCriterion,
  getTask2TrDefaultSeverity,
} from '../ielts-writing-framework/task2-tr-error-taxonomy.js';

function normalizeAlignedSpan(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase();
}

/**
 * Compare two severity levels by rank. Returns true if a is higher (lower rank number).
 * Treats absent severity as lowest priority (always loses to any present severity).
 */
function isHigherSeverity(a: ErrorSeverity | undefined, b: ErrorSeverity | undefined): boolean {
  // If only a has severity, a wins
  if (a !== undefined && b === undefined) return true;
  // If only b has severity, b wins (a doesn't)
  if (a === undefined && b !== undefined) return false;
  // If both are absent, they're equal (return false = keep original)
  if (a === undefined && b === undefined) return false;
  // Both present: compare ranks
  return ERROR_SEVERITY_RANK[a!] < ERROR_SEVERITY_RANK[b!];
}

/**
 * Collapse duplicate aligned spans to one example each.
 *
 * The surviving example keeps the slot of the span's first occurrence (so category
 * order and placement stay stable), but its content is the highest-severity
 * occurrence in full — correction, explanation, guidance and severity travel
 * together. Grafting a higher severity onto a lower-severity body would produce a
 * record whose rewrite and explanation do not match its severity.
 * Ties (equal or absent severity) keep the first occurrence.
 */
export function dedupeAlignedGrammarErrors(errors: GrammarError[]): GrammarError[] {
  // Map: normalized span -> slot of the first occurrence + the winning example
  const seenSpans = new Map<
    string,
    { categoryIndex: number; exampleIndex: number; winner: GrammarErrorExample }
  >();

  // First pass: record the first-occurrence slot and the highest-severity occurrence
  for (let categoryIndex = 0; categoryIndex < errors.length; categoryIndex++) {
    const errorCategory = errors[categoryIndex]!;
    for (let exampleIndex = 0; exampleIndex < errorCategory.examples.length; exampleIndex++) {
      const example = errorCategory.examples[exampleIndex]!;
      const key = normalizeAlignedSpan(example.text);
      if (!key) continue;

      const existing = seenSpans.get(key);
      if (!existing) {
        seenSpans.set(key, { categoryIndex, exampleIndex, winner: example });
      } else if (isHigherSeverity(example.severity, existing.winner.severity)) {
        existing.winner = example;
      }
    }
  }

  // Second pass: emit the winning example in the first occurrence's slot
  return errors
    .map((errorCategory, categoryIndex) => {
      const examples = errorCategory.examples
        .map((example, exampleIndex) => {
          const key = normalizeAlignedSpan(example.text);
          if (!key) return null;

          const info = seenSpans.get(key);
          if (info?.categoryIndex === categoryIndex && info?.exampleIndex === exampleIndex) {
            return info.winner;
          }
          return null;
        })
        .filter((ex) => ex !== null) as GrammarErrorExample[];

      return examples.length > 0
        ? { ...errorCategory, count: examples.length, examples }
        : null;
    })
    .filter((cat) => cat !== null) as GrammarError[];
}

/**
 * Apply per-task taxonomy defaults to model-reported errors.
 *
 * When errorType maps to a taxonomy entry of the essay's task:
 * - overwrite criterion with the derived value (model criterion is not trusted)
 * - fill severity from defaultSeverity only when the model omitted severity
 *
 * When errorType is absent or unknown for that task, keep model
 * criterion/severity as-is. Never produce undefined criterion.
 *
 * Task 1 derives from the full 23-code taxonomy. Task 2 only structures the
 * taskResponse criterion (TR codes); a Task 1 code or any unknown errorType on
 * a Task 2 essay derives nothing, so non-taskResponse errors keep the model's
 * free-text category and optional severity untouched.
 */
export function applyErrorCriterionDerivation(
  errors: GrammarError[],
  task: 'task1' | 'task2',
): GrammarError[] {
  const deriveCriterion = task === 'task1' ? deriveErrorCriterion : deriveTask2TrErrorCriterion;
  const defaultSeverity = task === 'task1' ? getDefaultSeverity : getTask2TrDefaultSeverity;
  return errors.map((errorCategory) => {
    const examples = errorCategory.examples.map((example) => {
      const derived = deriveCriterion(example.errorType);
      const taxonomySeverity = defaultSeverity(example.errorType);
      let next = example;

      if (derived !== null) {
        next = { ...next, criterion: derived };
      }
      // Model-provided severity wins; taxonomy default is a fill, not an override.
      if (next.severity === undefined && taxonomySeverity !== null) {
        next = { ...next, severity: taxonomySeverity };
      }

      return next;
    });

    return { ...errorCategory, examples };
  });
}
