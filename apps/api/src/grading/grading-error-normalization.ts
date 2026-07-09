import type { GrammarError } from '@writebuddy/contracts';

function normalizeAlignedSpan(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase();
}

export function dedupeAlignedGrammarErrors(errors: GrammarError[]): GrammarError[] {
  const seenSpans = new Set<string>();

  return errors.flatMap((errorCategory) => {
    const examples = errorCategory.examples.filter((example) => {
      const key = normalizeAlignedSpan(example.text);
      if (!key || seenSpans.has(key)) return false;

      seenSpans.add(key);
      return true;
    });

    return examples.length > 0
      ? [{ ...errorCategory, count: examples.length, examples }]
      : [];
  });
}
