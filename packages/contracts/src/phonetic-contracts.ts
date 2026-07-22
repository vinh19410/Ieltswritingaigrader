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
