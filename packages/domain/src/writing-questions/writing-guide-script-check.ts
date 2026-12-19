/**
 * Foreign-script scrub for writing-guide strings. The reasoning model
 * (gpt-5.6-luna) has code-switched Hebrew/Arabic/bidi glyphs into Vietnamese
 * text before (fixed for grading in commit 0c07eaff). Guide text goes through
 * the same model and gets baked into a versioned cache by prewarm, so a leak
 * there is permanent until the next version bump + re-prewarm — more severe
 * than the grading case. This module reports any non-Latin/Common/Inherited
 * glyph as a leak so the repair loop can re-run before persistence.
 *
 * The allowlist regex is duplicated from grading-output-script-sanitizer.ts
 * because that module is typed against GeneratedGradingResponse (a deep
 * structure); guides use an arbitrary-string surface. A future refactor could
 * extract the pattern to a shared primitive if a third caller appears.
 */
const FOREIGN_SCRIPT_PATTERN =
  /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]|[\p{Cf}]/u

export interface ScriptCheckResult {
  /** True when at least one foreign glyph was found in any string. */
  hasLeak: boolean
  /** Dot-paths (e.g. `sections[0].paraphraseHint`) that carried a foreign glyph. */
  leakPaths: string[]
}

/**
 * Walk every string leaf of `value` (objects/arrays/strings only) and report
 * any leaf whose text contains a foreign-script glyph. Returns paths so the
 * parser can surface them as a `non_vi_script` validation issue with detail.
 */
export function checkGuideTextForForeignScript(value: unknown, rootPath = ''): ScriptCheckResult {
  const leakPaths: string[] = []

  function walk(node: unknown, path: string): void {
    if (typeof node === 'string') {
      if (FOREIGN_SCRIPT_PATTERN.test(node)) leakPaths.push(path)
      return
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) walk(node[i], `${path}[${i}]`)
      return
    }
    if (node !== null && typeof node === 'object') {
      for (const key of Object.keys(node as Record<string, unknown>)) {
        const childPath = path ? `${path}.${key}` : key
        walk((node as Record<string, unknown>)[key], childPath)
      }
    }
  }

  walk(value, rootPath)
  return { hasLeak: leakPaths.length > 0, leakPaths }
}
