/**
 * Teacher-hint language gate for writing guides. Generate-path and admin PATCH
 * only — never call from parse or freshness, or a current-stamp English cache
 * becomes a 503 loop. Diacritics or a Vietnamese function-word pass; a long
 * Latin-only field fails even when the whole value sits inside one quote pair.
 */

const QUOTED_SPAN =
  /'[^']{1,240}'|"[^"]{1,240}"|'[^']{1,240}'|"[^"]{1,240}"/g

const VIETNAMESE_DIACRITIC =
  /[ăâêôơưđàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu

const VN_FUNCTION_WORDS = [
  'và', 'của', 'là', 'một', 'các', 'những', 'không', 'được', 'trong', 'với',
  'để', 'khi', 'thì', 'này', 'đó', 'từ', 'đến', 'về', 'cho', 'như', 'nhưng',
  'vì', 'nếu', 'hoặc', 'cũng', 'đã', 'sẽ', 'đang', 'bị', 'phải', 'nên',
  'còn', 'hơn', 'nhất', 'giữa', 'sau', 'trước', 'theo', 'bằng', 'thành',
  'thay', 'giữ', 'nêu', 'nhóm', 'viết', 'diễn', 'dùng', 'câu',
] as const

const VN_FUNCTION_WORD = new RegExp(
  `(?<!\\p{L})(?:${VN_FUNCTION_WORDS.join('|')})(?!\\p{L})`,
  'iu',
)

export interface GuideLanguageCheckResult {
  ok: boolean
}

export function checkGuideTeacherLanguage(sections: unknown): GuideLanguageCheckResult {
  if (!Array.isArray(sections)) return { ok: false }
  for (const section of sections) {
    if (!section || typeof section !== 'object') continue
    for (const field of collectCheckedFields(section as Record<string, unknown>)) {
      if (!teacherFieldIsVietnamese(field)) return { ok: false }
    }
  }
  return { ok: true }
}

function collectCheckedFields(section: Record<string, unknown>): string[] {
  switch (section.kind) {
    case 't1-introduction':
      return stringFields(section, ['paraphraseHint'])
    case 't1-overview':
      return stringFields(section, ['overviewHint'])
    case 't1-body':
      return stringFields(section, ['dataGrouping', 'comparisonFocus'])
    case 'intro':
      return stringFields(section, ['paraphraseHint', 'thesisHint'])
    case 'body': {
      const fields = stringFields(section, ['topicSentence'])
      const ideas = Array.isArray(section.ideas) ? section.ideas : []
      for (const idea of ideas) {
        if (!idea || typeof idea !== 'object') continue
        fields.push(...stringFields(idea as Record<string, unknown>, [
          'idea',
          'explain',
          'example',
          'effect',
        ]))
      }
      return fields
    }
    case 'conclusion':
      return stringFields(section, ['summary', 'restate'])
    default:
      return []
  }
}

function stringFields(source: Record<string, unknown>, keys: string[]): string[] {
  return keys.flatMap((key) => (typeof source[key] === 'string' ? [source[key] as string] : []))
}

function teacherFieldIsVietnamese(raw: string): boolean {
  const original = raw.normalize('NFC')
  const stripped = original.replace(QUOTED_SPAN, ' ')
  if (VIETNAMESE_DIACRITIC.test(stripped)) return true

  const remainderLetters = latinLetterCount(stripped)
  if (remainderLetters < 8) {
    const originalLetters = latinLetterCount(original)
    if (originalLetters < 8) return true
    if (!VIETNAMESE_DIACRITIC.test(original)) return false
  }

  return VN_FUNCTION_WORD.test(stripped)
}

function latinLetterCount(text: string): number {
  return text.match(/\p{Script=Latin}/gu)?.length ?? 0
}
