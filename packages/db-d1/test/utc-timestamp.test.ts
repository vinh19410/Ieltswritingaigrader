import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DrizzleQueryError } from 'drizzle-orm';
import { assertUtcIso24, toUtcIso24 } from '../src/utc-timestamp.js';
import { computeD1RowsPerInsert } from '../src/d1-batch-insert.js';
import { isD1UniqueConstraintError } from '../src/d1-error.js';

describe('utc-timestamp helpers', () => {
  it('formats Date, epoch ms, and offset strings into canonical 24-char UTC ISO', () => {
    assert.equal(toUtcIso24(new Date('2026-12-19T02:00:00.000Z')), '2026-12-19T02:00:00.000Z');
    assert.equal(toUtcIso24('2026-12-19T09:00:00+07:00'), '2026-12-19T02:00:00.000Z');
    assert.equal(toUtcIso24(0), '1970-01-01T00:00:00.000Z');
    assert.equal(assertUtcIso24('2026-12-19T02:00:00.123Z'), '2026-12-19T02:00:00.123Z');
  });

  it('rejects +07:00 offsets, missing millis, and invalid dates', () => {
    for (const bad of [
      '2026-12-19T09:00:00+07:00',
      '2026-12-19T02:00:00Z',
      '2026-02-30T00:00:00.000Z',
      'not-a-date',
    ]) {
      assert.throws(() => assertUtcIso24(bad), RangeError, `Expected throw for ${bad}`);
    }
    assert.throws(() => toUtcIso24('invalid-date'), RangeError);
  });
});

describe('D1 batch chunking & unique error helpers', () => {
  it('computes floor(90 / columnCount) with floor of 1', () => {
    assert.equal(computeD1RowsPerInsert(12), 7);
    assert.equal(computeD1RowsPerInsert(13), 6);
    assert.equal(computeD1RowsPerInsert(100), 1);
    assert.throws(() => computeD1RowsPerInsert(0), RangeError);
  });

  it('detects D1 unique errors across DrizzleQueryError cause and direct errors', () => {
    const wrapped = new DrizzleQueryError(
      'insert into "users" ...',
      [],
      new Error('D1_ERROR: UNIQUE constraint failed: users.auth_user_id: SQLITE_CONSTRAINT'),
    );
    assert.equal(isD1UniqueConstraintError(wrapped), true);
    assert.equal(isD1UniqueConstraintError(wrapped, 'users.auth_user_id'), true);
    assert.equal(isD1UniqueConstraintError(wrapped, 'orders.order_code'), false);

    const direct = new Error('SQLITE_CONSTRAINT_UNIQUE: transactions.sepay_id');
    assert.equal(isD1UniqueConstraintError(direct, 'sepay_id'), true);

    const other = new Error('D1_ERROR: NOT NULL constraint failed: users.tier');
    assert.equal(isD1UniqueConstraintError(other), false);
  });
});
