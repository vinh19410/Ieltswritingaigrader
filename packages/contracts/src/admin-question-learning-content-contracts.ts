import { z } from 'zod'
import { collocationGroupSchema, collocationSuggestionsResponseSchema } from './collocation-contracts.js'
import { sampleEssayResponseSchema, sampleEssaySectionSchema } from './sample-essay-contracts.js'
import { guideSectionSchema, writingGuideResponseSchema } from './writing-question-contracts.js'

/**
 * Admin edit bodies for the cached learning surfaces. Strict on purpose:
 * `generatedAt`, `version`, `sourceHash`, and `questionId` are server-owned
 * stamps — the server re-stamps them on write, so a client sending any of
 * them is spoofing and must be rejected, not ignored.
 */
export const adminWritingGuidePatchSchema = z
  .object({ sections: z.array(guideSectionSchema).min(1) })
  .strict()
export type AdminWritingGuidePatch = z.infer<typeof adminWritingGuidePatchSchema>

export const adminCollocationsPatchSchema = z
  .object({ groups: z.array(collocationGroupSchema).min(1) })
  .strict()
export type AdminCollocationsPatch = z.infer<typeof adminCollocationsPatchSchema>

export const adminSampleEssayPatchSchema = z
  .object({ sections: z.array(sampleEssaySectionSchema).min(1) })
  .strict()
export type AdminSampleEssayPatch = z.infer<typeof adminSampleEssayPatchSchema>

/**
 * Post-write side effects the admin UI must surface. `sampleEssayStale` says
 * the essay anchor no longer matches its sources; `publicWillLazyRegenerate`
 * narrows that to published questions, where the next unauthenticated public
 * read will spend tokens regenerating the essay.
 */
export const adminSurfaceCascadeSchema = z.object({
  sampleEssayStale: z.boolean(),
  publicWillLazyRegenerate: z.boolean(),
})
export type AdminSurfaceCascade = z.infer<typeof adminSurfaceCascadeSchema>

/**
 * Admin surface read/edit responses = the public surface shape plus admin-only
 * freshness metadata. `validity` distinguishes parseable-but-outdated caches
 * (`stale`) from current ones so the admin console can edit a stale cache
 * without the API 404-ing on it. MUST NOT expose `sourceHash` (or any other
 * internal anchor) — freshness is summarized by `validity`, not leaked.
 */
export const adminWritingGuideSurfaceResponseSchema = writingGuideResponseSchema.extend({
  validity: z.enum(['current', 'stale']),
  cascade: adminSurfaceCascadeSchema.optional(),
})
export type AdminWritingGuideSurfaceResponse = z.infer<
  typeof adminWritingGuideSurfaceResponseSchema
>

export const adminCollocationsSurfaceResponseSchema = collocationSuggestionsResponseSchema.extend({
  validity: z.enum(['current', 'stale']),
  cascade: adminSurfaceCascadeSchema.optional(),
})
export type AdminCollocationsSurfaceResponse = z.infer<
  typeof adminCollocationsSurfaceResponseSchema
>

export const adminSampleEssaySurfaceResponseSchema = sampleEssayResponseSchema.extend({
  validity: z.enum(['current', 'stale', 'legacy']),
  source: z.enum(['framework', 'legacy']),
})
export type AdminSampleEssaySurfaceResponse = z.infer<
  typeof adminSampleEssaySurfaceResponseSchema
>
