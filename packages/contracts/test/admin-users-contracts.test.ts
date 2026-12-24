import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  adminUserDetailSchema,
  adminUserListItemSchema,
  adminUserSubmissionsListQuerySchema,
  adminUsersListQuerySchema,
  adminUsersListResponseSchema,
} from '../src/admin-users-contracts.ts'

describe('admin users contracts', () => {
  it('coerces page/limit and defaults sort to createdAt', () => {
    const parsed = adminUsersListQuerySchema.parse({ page: '2', limit: '10' })
    assert.equal(parsed.page, 2)
    assert.equal(parsed.limit, 10)
    assert.equal(parsed.sort, 'createdAt')
    assert.equal(parsed.q, undefined)
  })

  it('accepts q and sort enums', () => {
    const parsed = adminUsersListQuerySchema.parse({
      q: '  alice@example.com  ',
      sort: 'overallBand',
    })
    assert.equal(parsed.q, 'alice@example.com')
    assert.equal(parsed.sort, 'overallBand')
  })

  it('rejects limit > 50 and invalid sort', () => {
    assert.equal(adminUsersListQuerySchema.safeParse({ limit: 51 }).success, false)
    assert.equal(adminUsersListQuerySchema.safeParse({ sort: 'email' }).success, false)
  })

  it('parses item with null overallBand and free plan', () => {
    const item = adminUserListItemSchema.parse({
      userId: 'user_1',
      displayName: 'Anonymous',
      email: null,
      imageUrl: null,
      plan: { tier: 'free', status: null, endDate: null },
      overallBand: null,
      lastGradedAt: null,
      createdAt: '2026-07-25T00:00:00.000Z',
    })
    assert.equal(item.overallBand, null)
    assert.equal(item.plan.tier, 'free')
  })

  it('requires universe on list response', () => {
    const ok = adminUsersListResponseSchema.safeParse({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
      universe: 'clerk',
    })
    assert.equal(ok.success, true)

    const registered = adminUsersListResponseSchema.safeParse({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
      universe: 'registered',
    })
    assert.equal(registered.success, true)

    const missing = adminUsersListResponseSchema.safeParse({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    })
    assert.equal(missing.success, false)
  })

  it('admin user detail matches list item shape', () => {
    const payload = {
      userId: 'user_1',
      displayName: 'Alice',
      email: 'a@example.com',
      imageUrl: null,
      plan: { tier: 'premium', status: 'active', endDate: null },
      overallBand: 6.5,
      lastGradedAt: '2026-07-25T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
    }
    assert.deepEqual(adminUserDetailSchema.parse(payload), adminUserListItemSchema.parse(payload))
  })

  it('coerces admin submissions list query with default limit 10', () => {
    const parsed = adminUserSubmissionsListQuerySchema.parse({})
    assert.equal(parsed.page, 1)
    assert.equal(parsed.limit, 10)
    assert.equal(adminUserSubmissionsListQuerySchema.safeParse({ limit: 51 }).success, false)
  })
})
