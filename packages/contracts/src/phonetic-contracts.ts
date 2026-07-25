import { z } from 'zod'

/**
 * Normalizes a pronunciation to one outer slash pair without changing its
 * internal notation.
 */
export function normalizePhonetic(value: string): string {
  const core = value.trim().replace(/^\/+|\/+$/g, '').trim()
  return core ? `/${core}/` : ''
}

export function tryNormalizePhonetic(value: unknown): string | null {
  const parsed = phoneticSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export const phoneticSchema = z
  .string()
  .transform(normalizePhonetic)
  .refine((value) => value.length > 2, 'Phonetic pronunciation cannot be empty')

/**
 * Detects English pronunciation-guide respelling (e.g. "WAH-ching", "kuhm-PEHRZ",
 * "prih-FUR") that models sometimes substitute for real IPA transcription. Standard
 * IPA never uses uppercase Latin letters, so any uppercase run — alone or after a
 * hyphen — is a reliable respelling signal without needing a full IPA allowlist.
 */
export function looksLikeEnglishRespelling(core: string): boolean {
  return /[A-Z]{2,}|[A-Za-z]+-[A-Z]+/u.test(core)
}

/**
 * Generation-only variant of {@link phoneticSchema}. Rejects English respelling in
 * addition to the shared empty/slash checks. Must never replace `phoneticSchema` on
 * cache or vocabulary read paths — those stay fail-closed on the current rules only
 * so already-cached entries keep serving instead of 500-ing (see `vocabulary.service.ts`).
 */
export const strictPhoneticSchema = phoneticSchema.refine(
  (value) => !looksLikeEnglishRespelling(value.slice(1, -1)),
  'Phonetic pronunciation must use IPA notation (e.g. /fəˈnet.ɪk/), not English respelling like /WAH-ching/',
)
