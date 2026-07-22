import type { ImprovedEssayCollocation } from './grading-contracts.js'
import { normalizePhonetic } from './phonetic-contracts.js'

const REQUIRED_PHONETICS = new Map<string, string>([
  ['pay attention to', 'peɪ əˈtɛn.ʃən tuː'],
])

export interface PreparedImprovedEssayCollocations {
  collocations: ImprovedEssayCollocation[]
  missingPhrases: string[]
  changed: boolean
}

export function normalizeImprovedEssayCollocation(
  collocation: ImprovedEssayCollocation,
): ImprovedEssayCollocation {
  const phrase = normalizeSpaces(collocation.phrase)
  const requiredPhonetic = REQUIRED_PHONETICS.get(normalizePhraseKey(phrase))

  return {
    phrase,
    phonetic: normalizePhonetic(requiredPhonetic ?? collocation.phonetic),
    meaningVi: collocation.meaningVi.trim(),
  }
}

export function improvedEssayCollocationPhraseMatchesRewrite(
  fullEssayRewrite: string,
  phrase: string,
): boolean {
  const normalizedPhrase = normalizeSpaces(phrase)
  if (!fullEssayRewrite || !normalizedPhrase) return false

  return fullEssayRewrite.toLowerCase().includes(normalizedPhrase.toLowerCase())
}

export function prepareImprovedEssayCollocationsForRewrite(
  fullEssayRewrite: string,
  collocations: ImprovedEssayCollocation[],
): PreparedImprovedEssayCollocations {
  const normalized = collocations.map(normalizeImprovedEssayCollocation)
  const missingPhrases = normalized
    .filter((collocation) => !improvedEssayCollocationPhraseMatchesRewrite(fullEssayRewrite, collocation.phrase))
    .map((collocation) => collocation.phrase)

  return {
    collocations: normalized,
    missingPhrases,
    changed: normalized.some((collocation, index) => {
      const original = collocations[index]
      return (
        original === undefined ||
        collocation.phrase !== original.phrase ||
        collocation.phonetic !== original.phonetic ||
        collocation.meaningVi !== original.meaningVi
      )
    }),
  }
}

export function hasCompleteImprovedEssayCollocationMatch(
  fullEssayRewrite: string,
  collocations: ImprovedEssayCollocation[],
): boolean {
  if (collocations.length !== 10) return false

  return prepareImprovedEssayCollocationsForRewrite(fullEssayRewrite, collocations).missingPhrases.length === 0
}

function normalizeSpaces(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function normalizePhraseKey(value: string): string {
  return normalizeSpaces(value).toLowerCase()
}
