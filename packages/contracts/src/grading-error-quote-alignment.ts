import type { GrammarError } from './grading-contracts.js'

export type EssayQuoteMatch = {
  text: string
  start: number
  end: number
}

type SearchIndex = {
  text: string
  starts: number[]
  ends: number[]
}

const BOUNDARY_QUOTES = /^[`"'“”‘’\s]+|[`"'“”‘’\s]+$/gu
const BOUNDARY_ELLIPSES = /^(?:\.{3}|…)+\s*|\s*(?:\.{3}|…)+$/gu
const TOKEN_CONNECTORS = /['"’‘`´‐‑‒–—―-]/u

function normalizeCharacter(char: string): string {
  const normalized = char.normalize('NFKC')
  if (/^\s$/u.test(normalized)) return ' '
  if (/^[‘’‚‛`´]$/u.test(normalized)) return "'"
  if (/^[“”„‟]$/u.test(normalized)) return '"'
  if (/^[‐‑‒–—―]$/u.test(normalized)) return '-'
  if (normalized === '…') return '...'
  return normalized.toLocaleLowerCase()
}

function stripBoundaryNoise(value: string): string {
  return value
    .trim()
    .replace(BOUNDARY_QUOTES, '')
    .trim()
    .replace(BOUNDARY_ELLIPSES, '')
    .trim()
    .replace(BOUNDARY_QUOTES, '')
    .trim()
}

function quoteVariants(quote: string): string[] {
  return Array.from(new Set([stripBoundaryNoise(quote), quote.trim()].filter(Boolean)))
}

function createSearchIndex(value: string): SearchIndex {
  const chars: string[] = []
  const starts: number[] = []
  const ends: number[] = []
  let previousWasSpace = true

  for (let index = 0; index < value.length;) {
    const rawChar = value[index] ?? ''
    const codePoint = rawChar.codePointAt(0) ?? rawChar.charCodeAt(0)
    const char = String.fromCodePoint(codePoint)
    const rawEnd = index + char.length
    const normalized = normalizeCharacter(char)

    for (const normalizedChar of normalized) {
      const isSpace = normalizedChar === ' '
      if (isSpace && previousWasSpace) continue

      chars.push(normalizedChar)
      starts.push(index)
      ends.push(rawEnd)
      previousWasSpace = isSpace
    }

    index = rawEnd
  }

  while (chars[chars.length - 1] === ' ') {
    chars.pop()
    starts.pop()
    ends.pop()
  }

  return { text: chars.join(''), starts, ends }
}

function hasEnoughSignal(normalizedQuote: string): boolean {
  const words = normalizedQuote.match(/[\p{L}\p{N}]+/gu) ?? []
  const compactLength = words.join('').length
  return words.length >= 2 || compactLength >= 8
}

function hasAlphaNumericSignal(value: string): boolean {
  return /[\p{L}\p{N}]/u.test(createSearchIndex(value).text)
}

function startsOrEndsWithAlphaNumeric(value: string): boolean {
  const normalized = createSearchIndex(value).text
  return /^[\p{L}\p{N}]/u.test(normalized) || /[\p{L}\p{N}]$/u.test(normalized)
}

function isTokenChar(value: string | undefined): boolean {
  return typeof value === 'string' && (/^[\p{L}\p{N}]$/u.test(value) || TOKEN_CONNECTORS.test(value))
}

function hasTokenBoundary(content: string, start: number, end: number): boolean {
  return !isTokenChar(content[start - 1]) && !isTokenChar(content[end])
}

function findRawMatches(content: string, quote: string): EssayQuoteMatch[] {
  if (!hasAlphaNumericSignal(quote)) return []

  const matches: EssayQuoteMatch[] = []
  const needsTokenBoundary = startsOrEndsWithAlphaNumeric(quote)
  let searchFrom = 0
  let index = content.indexOf(quote, searchFrom)

  while (index !== -1) {
    const end = index + quote.length
    if (!needsTokenBoundary || hasTokenBoundary(content, index, end)) {
      matches.push({ text: content.slice(index, end), start: index, end })
    }

    searchFrom = index + quote.length
    index = content.indexOf(quote, searchFrom)
  }

  return matches
}

function dedupeMatches(matches: EssayQuoteMatch[]): EssayQuoteMatch[] {
  const seen = new Set<string>()
  return matches.filter((match) => {
    const key = `${match.start}:${match.end}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function findEssayQuoteMatches(content: string, quote: string): EssayQuoteMatch[] {
  for (const variant of quoteVariants(quote)) {
    const rawMatches = findRawMatches(content, variant)
    if (rawMatches.length > 0) return dedupeMatches(rawMatches)
  }

  const contentIndex = createSearchIndex(content)

  for (const variant of quoteVariants(quote)) {
    const matches: EssayQuoteMatch[] = []
    const normalizedQuote = createSearchIndex(variant).text
    if (!normalizedQuote || !hasEnoughSignal(normalizedQuote)) continue
    const needsTokenBoundary = startsOrEndsWithAlphaNumeric(variant)

    let searchFrom = 0
    let index = contentIndex.text.indexOf(normalizedQuote, searchFrom)

    while (index !== -1) {
      const start = contentIndex.starts[index]
      const end = contentIndex.ends[index + normalizedQuote.length - 1]
      if (start !== undefined && end !== undefined && (!needsTokenBoundary || hasTokenBoundary(content, start, end))) {
        matches.push({ text: content.slice(start, end), start, end })
      }

      searchFrom = index + normalizedQuote.length
      index = contentIndex.text.indexOf(normalizedQuote, searchFrom)
    }

    if (matches.length > 0) return dedupeMatches(matches)
  }

  return []
}

export function alignEssayQuoteToText(content: string, quote: string): EssayQuoteMatch | null {
  return findEssayQuoteMatches(content, quote)[0] ?? null
}

export function alignGrammarErrorsToEssay(content: string, errors: GrammarError[]): GrammarError[] {
  return errors.flatMap((errorCategory) => {
    const examples = errorCategory.examples.flatMap((example) => {
      const match = alignEssayQuoteToText(content, example.text)
      return match ? [{ ...example, text: match.text }] : []
    })

    return examples.length > 0 ? [{ ...errorCategory, count: Math.max(errorCategory.count, examples.length), examples }] : []
  })
}
