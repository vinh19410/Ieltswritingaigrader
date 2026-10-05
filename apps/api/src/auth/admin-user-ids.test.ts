import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  parseAdminUserIds,
  parseContentEditorUserIds,
} from './admin-user-ids';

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

describe('parseContentEditorUserIds', () => {
  it('returns empty set for undefined, null, empty, and whitespace-only values', () => {
    assert.equal(parseContentEditorUserIds(undefined).size, 0);
    assert.equal(parseContentEditorUserIds(null).size, 0);
    assert.equal(parseContentEditorUserIds('').size, 0);
    assert.equal(parseContentEditorUserIds('   ').size, 0);
  });

  it('parses comma-separated ids with trimming and deduplication', () => {
    const ids = parseContentEditorUserIds('user_x, user_y ,user_x');
    assert.equal(ids.size, 2);
    assert.equal(ids.has('user_x'), true);
    assert.equal(ids.has('user_y'), true);
  });
});
