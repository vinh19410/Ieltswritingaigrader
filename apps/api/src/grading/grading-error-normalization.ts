import type { GrammarError, ErrorSeverity, GrammarErrorExample } from '@writebuddy/contracts';
import {
  ERROR_SEVERITY_RANK,
  deriveErrorCriterion,
  getDefaultSeverity,
} from '../ielts-writing-framework/task1-error-taxonomy';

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
 * Filter errors by band: keep only critical+major at band <= 6.0, keep all at band > 6.0.
 * Errors with no severity are ALWAYS kept (absent severity is unknown, not low).
 * Recompute count for each category; drop categories with zero examples.
 */
export function filterErrorsByBand(errors: GrammarError[], overallBand: number): GrammarError[] {
  if (overallBand > 6.0) {
    // Keep all levels
    return errors;
  }

  // Band <= 6.0: drop minor and low, keep critical, major, and unknown (undefined)
  const filtered = errors.flatMap((errorCategory) => {
    const examples = errorCategory.examples.filter((example) => {
      if (example.severity === undefined) return true; // Always keep unknown
      if (example.severity === 'critical' || example.severity === 'major') return true;
      return false; // Drop minor and low
    });

    return examples.length > 0
      ? [{ ...errorCategory, count: examples.length, examples }]
      : [];
  });

  return filtered;
}

/**
 * Apply Task 1 taxonomy defaults to model-reported errors.
 *
 * When errorType maps to a taxonomy entry:
 * - overwrite criterion with the derived value (model criterion is not trusted)
 * - fill severity from defaultSeverity only when the model omitted severity
 *
 * When errorType is absent or unknown, keep model criterion/severity as-is.
 * Never produce undefined criterion.
 */
export function applyTask1ErrorCriterionDerivation(errors: GrammarError[]): GrammarError[] {
  return errors.map((errorCategory) => {
    const examples = errorCategory.examples.map((example) => {
      const derived = deriveErrorCriterion(example.errorType);
      const defaultSeverity = getDefaultSeverity(example.errorType);
      let next = example;

      if (derived !== null) {
        next = { ...next, criterion: derived };
      }
      // Model-provided severity wins; taxonomy default is a fill, not an override.
      if (next.severity === undefined && defaultSeverity !== null) {
        next = { ...next, severity: defaultSeverity };
      }

      return next;
    });

    return { ...errorCategory, examples };
  });
}
