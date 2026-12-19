import { TASK2_TEMPLATE_EXAMPLE_VALUES, TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS } from './writing-guide-task2-template-example.js'

/**
 * Exact-match template-echo detection for Task 2 writing guides.
 *
 * An "echo" is a guide whose fields copy the placeholder prose the Task 2
 * prompt once embedded in its example JSON (see
 * `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS`). Detection runs on normalized text
 * (NFC, trimmed, whitespace-collapsed, lowercased, trailing punctuation
 * stripped) — never on fuzzy similarity, which would need tuning and would
 * false-positive on short instructional Vietnamese.
 *
 * A guide is an echo when any of these holds:
 *
 * Legacy example family (everyday placeholder prose the old prompt embedded):
 * - EVERY legacy chain anchor matches a paraphrasing chain step (equality per
 *   step). The full template chain is a strong signal; one or two matching
 *   steps are NOT, because those sentences are the natural way to describe a
 *   noise-pollution topic — a legitimate guide can produce them on its own,
 *   and a false positive here would loop regeneration forever on a valid
 *   question (repair throws after one attempt and failures are never cached).
 * - Two or more DISTINCT teacher-hint fields contain a legacy hint anchor
 *   (containment). A real echo copies many fields at once; a single
 *   coincidental phrase in one field must pass.
 * - At least one chain anchor AND at least one hint field match together.
 *
 * Current example family (the neutral position descriptors now rendered):
 * - ANY single match, hint containment or chain-step equality. These are
 *   bracketed meta-descriptors like "(viết lại đề bài này thành 1 câu)" that
 *   a legitimate, topic-specific guide can never contain, so even one copied
 *   value is a certain echo — and without this family an echo of the CURRENT
 *   example would be cached and invisible to the template_echo metric.
 *
 * The function is total: it reads only validated-shape data at the parse call
 * site, guards every access itself, and returns a boolean for any input —
 * the generate path has no try/catch around validation and the read path
 * swallows throws as silent cache misses, so a throw here would surface as a
 * user-facing 503 or an invisible regeneration loop.
 */
export function detectTask2TemplateEcho(sections: unknown): boolean {
  if (!Array.isArray(sections)) return false

  const hintFields = collectTask2HintFields(sections).map(normalizeForEchoMatch)
  const chainSteps = collectChainSteps(sections)
  if (hintFields.length === 0 && chainSteps.size === 0) return false

  const { hintStrings, chainStrings } = TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS
  const hintAnchors = hintStrings.map(normalizeForEchoMatch)
  const fieldsWithAnchor = hintFields.filter(
    (field) => hintAnchors.some((anchor) => anchor.length > 0 && field.includes(anchor)),
  ).length

  const chainAnchorHits = chainStrings.filter(
    (anchor) => chainSteps.has(normalizeForEchoMatch(anchor)),
  ).length

  const legacyEcho =
    chainAnchorHits === chainStrings.length
    || fieldsWithAnchor >= 2
    || (chainAnchorHits >= 1 && fieldsWithAnchor >= 1)
  if (legacyEcho) return true

  // Current-render family: derived from the live example values so the
  // anchors can never drift from what the prompt actually shows.
  const exampleValues: readonly unknown[] = Object.values(TASK2_TEMPLATE_EXAMPLE_VALUES)
  const neutralHintAnchors = exampleValues
    .filter((value): value is string => typeof value === 'string')
    .map(normalizeForEchoMatch)
  const neutralChainAnchors = [
    ...TASK2_TEMPLATE_EXAMPLE_VALUES.chain1,
    ...TASK2_TEMPLATE_EXAMPLE_VALUES.chain2,
  ].map(normalizeForEchoMatch)
  const neutralHintHit = hintFields.some(
    (field) => neutralHintAnchors.some((anchor) => anchor.length > 0 && field.includes(anchor)),
  )
  const neutralChainHit = neutralChainAnchors.some((anchor) => chainSteps.has(anchor))
  return neutralHintHit || neutralChainHit
}

/**
 * Normalize both sides of every comparison the same way: NFC, trim, collapse
 * whitespace, lowercase, strip trailing punctuation/symbols. Stripping the
 * tail makes anchors robust to a copied field that keeps or drops the final
 * period of the placeholder.
 */
function normalizeForEchoMatch(value: string): string {
  return value
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+$/u, '')
}

/**
 * Teacher-hint string fields of the Task 2 scaffold, defensively extracted.
 * Keep this list in sync with the Task 2 scaffold kinds in
 * `guideSectionSchema` (contracts): a teacher-hint field added to the schema
 * later is invisible to echo detection until it is listed here.
 */
function collectTask2HintFields(sections: unknown[]): string[] {
  const fields: string[] = []
  for (const section of sections) {
    if (!section || typeof section !== 'object') continue
    const record = section as Record<string, unknown>
    switch (record.kind) {
      case 'intro':
        pushStringFields(record, ['paraphraseHint', 'thesisHint'], fields)
        break
      case 'body':
        pushStringFields(record, ['topicSentence'], fields)
        pushIdeaFields(record, fields)
        break
      case 'conclusion':
        pushStringFields(record, ['summary', 'restate'], fields)
        break
      default:
        break
    }
  }
  return fields
}

function pushIdeaFields(section: Record<string, unknown>, fields: string[]): void {
  const ideas = section.ideas
  if (!Array.isArray(ideas)) return
  for (const idea of ideas) {
    if (!idea || typeof idea !== 'object') continue
    pushStringFields(idea as Record<string, unknown>, ['idea', 'explain', 'example', 'effect'], fields)
  }
}

function pushStringFields(
  source: Record<string, unknown>,
  keys: string[],
  fields: string[],
): void {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.length > 0) fields.push(value)
  }
}

/** Normalized paraphrasing chain steps, flattened across every chain. */
function collectChainSteps(sections: unknown[]): Set<string> {
  const steps = new Set<string>()
  for (const section of sections) {
    if (!section || typeof section !== 'object') continue
    const record = section as Record<string, unknown>
    if (record.kind !== 'paraphrasing' || !Array.isArray(record.chains)) continue
    for (const chain of record.chains) {
      if (!Array.isArray(chain)) continue
      for (const step of chain) {
        if (typeof step === 'string' && step.length > 0) steps.add(normalizeForEchoMatch(step))
      }
    }
  }
  return steps
}
