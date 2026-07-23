import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseAdminUserIds } from './admin-user-ids';

describe('parseAdminUserIds', () => {
  it('returns empty set for undefined, null, and empty string', () => {
    assert.equal(parseAdminUserIds(undefined).size, 0);
    assert.equal(parseAdminUserIds(null).size, 0);
    assert.equal(parseAdminUserIds('').size, 0);
    assert.equal(parseAdminUserIds('   ').size, 0);
  });

  it('parses comma-separated ids and trims whitespace', () => {
    const ids = parseAdminUserIds('user_a, user_b ,user_c');
    assert.equal(ids.size, 3);
    assert.equal(ids.has('user_a'), true);
    assert.equal(ids.has('user_b'), true);
    assert.equal(ids.has('user_c'), true);
  });

  it('ignores empty tokens between commas', () => {
    const ids = parseAdminUserIds('user_a,, ,user_b');
    assert.equal(ids.size, 2);
    assert.equal(ids.has('user_a'), true);
    assert.equal(ids.has('user_b'), true);
  });

  it('accepts a single id', () => {
    const ids = parseAdminUserIds('user_only');
    assert.equal(ids.size, 1);
    assert.equal(ids.has('user_only'), true);
  });
});
