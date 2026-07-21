export type ImprovedEssayParagraphs = [string, string, string, string]

const blankLineSeparator = /\r?\n[^\S\r\n]*\r?\n(?:[^\S\r\n]*\r?\n)*/u
const containsBlankLine = /\r?\n[^\S\r\n]*\r?\n/u

export function joinImprovedEssayParagraphs(paragraphs: readonly string[]): string | null {
  if (paragraphs.length !== 4) return null

  const normalized = paragraphs.map((paragraph) => paragraph.trim())
  if (normalized.some((paragraph) => !paragraph || containsBlankLine.test(paragraph))) return null

  return normalized.join('\n\n')
}

export function splitImprovedEssayParagraphs(value: string): ImprovedEssayParagraphs | null {
  const normalized = value.trim()
  if (!normalized) return null

  const paragraphs = normalized.split(blankLineSeparator).map((paragraph) => paragraph.trim())
  if (paragraphs.length !== 4 || paragraphs.some((paragraph) => !paragraph)) return null

  return [paragraphs[0]!, paragraphs[1]!, paragraphs[2]!, paragraphs[3]!]
}
