import { z } from 'zod'

/** Admin ops: paginated user directory query. */
export const adminUsersListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(['createdAt', 'lastGradedAt', 'overallBand']).default('createdAt'),
})
export type AdminUsersListQuery = z.infer<typeof adminUsersListQuerySchema>

export const adminUserPlanSchema = z.object({
  tier: z.string().min(1),
  status: z.string().nullable(),
  endDate: z.string().nullable(),
})
export type AdminUserPlan = z.infer<typeof adminUserPlanSchema>

export const adminUserListItemSchema = z.object({
  userId: z.string().min(1),
  displayName: z.string().min(1),
  email: z.string().nullable(),
  imageUrl: z.string().nullable(),
  plan: adminUserPlanSchema,
  overallBand: z.number().nullable(),
  lastGradedAt: z.string().nullable(),
  createdAt: z.string().min(1),
})
export type AdminUserListItem = z.infer<typeof adminUserListItemSchema>

/**
 * `universe` documents what `total` counts:
 * - clerk: full Clerk account directory (createdAt sort, legacy VPS API only)
 * - registered: every account in `auth_users` (createdAt sort, Worker API)
 * - graded: distinct users with grading_results (lastGradedAt / overallBand sort)
 */
export const adminUsersListResponseSchema = z.object({
  items: z.array(adminUserListItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  totalPages: z.number().int().min(0),
  universe: z.enum(['clerk', 'graded', 'registered']),
})
export type AdminUsersListResponse = z.infer<typeof adminUsersListResponseSchema>

/** Single admin user profile — same fields as list row. */
export const adminUserDetailSchema = adminUserListItemSchema
export type AdminUserDetail = z.infer<typeof adminUserDetailSchema>

/** Paginated submissions for a target user under admin. */
export const adminUserSubmissionsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
})
export type AdminUserSubmissionsListQuery = z.infer<
  typeof adminUserSubmissionsListQuerySchema
>
