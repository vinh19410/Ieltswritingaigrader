import { guideSectionSchema, type GuideSection } from '@writebuddy/contracts'
import { checkGuideTeacherLanguage } from './writing-guide-language-check.js'
import { checkGuideTextForForeignScript } from './writing-guide-script-check.js'
import { detectTask2TemplateEcho } from './writing-guide-echo-detector.js'
import { WRITING_GUIDE_ECHO_ISSUE_CODE } from './writing-guide-task2-template-example.js'

type ParseResult =
  | { ok: true; sections: GuideSection[] }
  | { ok: false; issues: string[] }

/**
 * Parse + validate the model's raw JSON output for a writing guide.
 *
 * Validation layers (each returns an issue code that feeds the repair prompt):
 *  1. `invalid_json` — body is not parseable JSON.
 *  2. `missing_sections` — no `sections` array or empty.
 *  3. `non_vi_script` — a string leaf carries a foreign-script glyph (Hebrew,
 *     Arabic, bidi, CJK, ...). Critical for guides because prewarm bakes the
 *     output into a versioned cache that survives until the next bump.
 *  4. zod per-kind structural errors — surface as the underlying issue codes.
 *  5. Task 2 role/parity — exactly intro + body×2 + conclusion + paraphrasing.
 *  6. `template_echo` — Task 2 fields copy the prompt's old example JSON
 *     placeholders (exact-match anchors). This layer is what makes echoed
 *     guides unpersistable AND lazily invalidates already-cached echoes: the
 *     read-time freshness gate re-parses cached sections through here, so an
 *     echo cache fails the gate and regenerates without a version bump.
 *
 * Returns `{ ok: false, issues }` rather than throwing so the caller
 * (`runValidatedWritingGeneration`) can run one repair attempt.
 */
export function parseGeneratedWritingGuide(
  task: string,
  text: string,
): ParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, issues: ['invalid_json'] }
  }

  const rawSections = (parsed as { sections?: unknown }).sections
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    return { ok: false, issues: ['missing_sections'] }
  }

  // Script-leak check runs before structural zod validation: a structurally
  // valid response that leaked a glyph still fails here, and the repair prompt
  // (non_vi_script) tells the model exactly what to fix.
  const scriptCheck = checkGuideTextForForeignScript(parsed, '')
  if (scriptCheck.hasLeak) {
    return { ok: false, issues: ['non_vi_script'] }
  }

  const sectionResults: GuideSection[] = []
  for (let i = 0; i < rawSections.length; i += 1) {
    const result = guideSectionSchema.safeParse(rawSections[i])
    if (!result.success) {
      // Collapse zod error messages into a single stable `structure` issue
      // code. We deliberately do NOT forward the raw zod message (which can
      // contain model-controlled field values) into the repair prompt — it
      // flows back into a system instruction, so we keep the trust boundary
      // clean by using a fixed code the repair text knows how to handle.
      return { ok: false, issues: ['structure'] }
    }
    sectionResults.push(stripBodyCollocations(result.data))
  }

  if (task === 'task2' && !hasTask2Framework(sectionResults)) {
    return { ok: false, issues: ['missing_sections'] }
  }
  if (task === 'task1' && !hasTask1Framework(sectionResults)) {
    return { ok: false, issues: ['missing_sections'] }
  }

  // Template-echo gate sits after zod so the detector only ever sees
  // validated string fields, and it is Task 2-only: the legacy anchors are
  // Task 2 example prose, and Task 1 trend language can legitimately
  // resemble them.
  if (task === 'task2' && detectTask2TemplateEcho(sectionResults)) {
    return { ok: false, issues: [WRITING_GUIDE_ECHO_ISSUE_CODE] }
  }

  return { ok: true, sections: sectionResults }
}

/**
 * Generate-path / admin-PATCH wrapper. Language is intentionally after parse
 * so a current-stamp English cache still counts as fresh on the read path.
 */
export function validateGeneratedWritingGuide(
  task: string,
  text: string,
): ParseResult {
  const parsed = parseGeneratedWritingGuide(task, text)
  if (!parsed.ok) return parsed
  if (!checkGuideTeacherLanguage(parsed.sections).ok) {
    return { ok: false, issues: ['not_vietnamese'] }
  }
  return parsed
}

/**
 * Read-path freshness gate for cached guides: a version stamp alone does not
 * prove the cached sections went through the current parser (pre-framework
 * caches can carry the current stamp without the 4-part Task 2 framework), so
 * serving paths re-parse the cached sections and treat any failure as a cache
 * miss → regenerate. Callers keep serving the original Mongo bytes on a hit:
 * the parser strips embedded collocations from its result, and that stripped
 * shape must never replace the cached document.
 */
export function isCachedWritingGuideCurrent(task: string, sections: unknown): boolean {
  if (task !== 'task1' && task !== 'task2') return false
  try {
    return parseGeneratedWritingGuide(task, JSON.stringify({ sections })).ok
  } catch {
    return false
  }
}

/**
 * The embedded collocations field is a legacy compat surface: the guide prompt
 * no longer asks for collocations (the right-side collocation panel owns that
 * via a dedicated endpoint), and any collocations a model still emits by habit
 * are stripped here so newly generated docs never persist them. Cached docs
 * from older schema versions are never re-stripped on read; the version check
 * in the service regenerates them lazily instead of serving stale chips.
 */
function stripBodyCollocations(section: GuideSection): GuideSection {
  return section.kind === 'body' ? { ...section, collocations: [] } : section
}

/**
 * Task 2 must contain: exactly one intro, two bodies, one conclusion, and at
 * least one paraphrasing. Extra sections (beyond these five) also fail so the
 * model cannot smuggle in generic leftovers.
 */
function hasTask2Framework(sections: GuideSection[]): boolean {
  let intro = 0
  let body = 0
  let conclusion = 0
  let paraphrasing = 0
  for (const s of sections) {
    if (s.kind === 'intro') intro += 1
    else if (s.kind === 'body') body += 1
    else if (s.kind === 'conclusion') conclusion += 1
    else if (s.kind === 'paraphrasing') paraphrasing += 1
    else return false // any other kind breaks parity
  }
  return intro === 1 && body === 2 && conclusion === 1 && paraphrasing >= 1
}

/**
 * Task 1 must contain exactly the four scaffold sections in order. Body
 * titles are compared after trim + case normalization: the model sometimes
 * pads casing/whitespace, which is cosmetic and must not burn a paid repair
 * attempt. Everything else stays strict — kinds, order, and the visualType
 * enum (enforced upstream by zod).
 */
function hasTask1Framework(sections: GuideSection[]): boolean {
  if (sections.length !== 4) return false
  const [introduction, overview, body1, body2] = sections
  const normalizedTitle = (value: string) => value.trim().toLowerCase()
  return introduction.kind === 't1-introduction'
    && overview.kind === 't1-overview'
    && body1.kind === 't1-body'
    && normalizedTitle(body1.title) === 'body 1'
    && body2.kind === 't1-body'
    && normalizedTitle(body2.title) === 'body 2'
}
