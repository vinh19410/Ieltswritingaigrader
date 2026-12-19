import { type GeneratedGradingResponse } from '@writebuddy/contracts';

/**
 * Result of one sanitize pass: which dot-path fields carried a non-allowed script
 * glyph (for the retry-vs-strip decision and logging), and a deep-cloned copy of
 * the response with those glyphs removed and orphan punctuation cleaned up.
 */
export type ScriptSanitizeResult = {
  foreignFieldPaths: string[];
  sanitized: GeneratedGradingResponse;
};

/**
 * Anything outside Latin (English/Vietnamese letters), Common (digits, punctuation,
 * most symbols/emoji), and Inherited (combining marks) counts as a foreign script
 * glyph. This is a positive allowlist so coverage is exhaustive by construction —
 * a future script leak (Arabic, Cyrillic, Hangul, CJK, ...) is caught without the
 * denylist needing to enumerate it.
 *
 * Format-control code points (`\p{Cf}` — RLO/LRO, LRM/RLM, ZWJ/ZWNJ, bidi
 * isolates, ...) are unioned in explicitly even though most of them sit in
 * `Script=Common`: a single RLO can flip Vietnamese display on any RTL-aware
 * surface, so they count as foreign regardless of their script property.
 */
const FOREIGN_SCRIPT_PATTERN =
  /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]|[\p{Cf}]/u;

function isForeignCodePoint(codePoint: number): boolean {
  return FOREIGN_SCRIPT_PATTERN.test(String.fromCodePoint(codePoint));
}

/** True when a code point is foreign AND was not exempted by learner-supplied input. */
function isForeign(codePoint: number, allowedForeignSet: ReadonlySet<number>): boolean {
  return isForeignCodePoint(codePoint) && !allowedForeignSet.has(codePoint);
}

/**
 * Walks the learner's raw essay + question once and collects every foreign-script
 * code point they legitimately used. A glyph that already appears in learner input
 * is never treated as a model leak — e.g. a Hebrew quote the student themselves
 * typed into the essay must not trigger a false-positive strip/reject.
 */
function buildAllowedCodePointSet(essay: string, question: string): Set<number> {
  const allowed = new Set<number>();
  for (const ch of `${essay}\n${question}`) {
    const codePoint = ch.codePointAt(0);
    if (codePoint !== undefined && isForeignCodePoint(codePoint)) {
      allowed.add(codePoint);
    }
  }
  return allowed;
}

/** Collapses whitespace left behind by a removed glyph so punctuation never floats. */
function cleanupPunctuationSpacing(text: string): string {
  return text
    .replace(/\s+([.,;:!?…])/gu, '$1')
    .replace(/\s{2,}/gu, ' ')
    .trim();
}

/**
 * Drops every foreign, non-allowed code point from `text`, iterating full code
 * points (via `for...of`) rather than UTF-16 units so a surrogate pair is never
 * split in half. Reports how many code points were dropped so the caller can
 * distinguish a real script leak from benign whitespace cleanup — cosmetic
 * spacing must never masquerade as a leak.
 */
function stripForeignCodePoints(
  text: string,
  allowedForeignSet: ReadonlySet<number>,
): { stripped: string; droppedCount: number } {
  let stripped = '';
  let droppedCount = 0;
  for (const ch of text) {
    const codePoint = ch.codePointAt(0);
    if (codePoint !== undefined && isForeign(codePoint, allowedForeignSet)) {
      droppedCount += 1;
      continue;
    }
    stripped += ch;
  }
  return { stripped, droppedCount };
}

/**
 * Strips foreign code points from `text` and normalizes the whitespace left
 * behind. `droppedCount` reflects only the strip step — cleanup running on an
 * already-clean string never counts as a leak.
 */
function stripForeign(
  text: string,
  allowedForeignSet: ReadonlySet<number>,
): { result: string; droppedCount: number } {
  const { stripped, droppedCount } = stripForeignCodePoints(text, allowedForeignSet);
  return { result: cleanupPunctuationSpacing(stripped), droppedCount };
}

/**
 * Recursively visits every string leaf of `node` (objects and arrays only — the
 * grading response has no other container shapes), rewriting it in place with
 * whatever `onLeaf` returns. Path uses `key` for object properties and `[index]`
 * for array entries, e.g. `taskResponse.strengths[0].upgradeHint`.
 */
function walkStrings(
  node: unknown,
  path: string,
  onLeaf: (path: string, text: string) => string,
): unknown {
  if (typeof node === 'string') {
    return onLeaf(path, node);
  }

  if (Array.isArray(node)) {
    for (let index = 0; index < node.length; index += 1) {
      node[index] = walkStrings(node[index], `${path}[${index}]`, onLeaf);
    }
    return node;
  }

  if (node !== null && typeof node === 'object') {
    for (const key of Object.keys(node as Record<string, unknown>)) {
      const childPath = path ? `${path}.${key}` : key;
      (node as Record<string, unknown>)[key] = walkStrings(
        (node as Record<string, unknown>)[key],
        childPath,
        onLeaf,
      );
    }
    return node;
  }

  return node;
}

/**
 * Reports and strips any glyph in `response` whose Unicode script is neither
 * Latin, Common, nor Inherited, unless the learner themselves used that glyph in
 * their essay or question. Pure and synchronous: the caller decides whether to
 * reject (non-final attempt) or use the sanitized copy (final attempt), and logs
 * accordingly — this module never logs and never mutates its input.
 */
export function sanitizeGeneratedGradingResponse(
  response: GeneratedGradingResponse,
  learnerInput: { essay: string; question: string },
): ScriptSanitizeResult {
  const allowedForeignSet = buildAllowedCodePointSet(learnerInput.essay, learnerInput.question);
  const sanitized = structuredClone(response) as GeneratedGradingResponse;
  const foreignFieldPaths: string[] = [];

  walkStrings(sanitized, '', (path, text) => {
    const { result, droppedCount } = stripForeign(text, allowedForeignSet);
    if (droppedCount > 0) {
      foreignFieldPaths.push(path);
    }
    return result;
  });

  return { foreignFieldPaths, sanitized };
}
