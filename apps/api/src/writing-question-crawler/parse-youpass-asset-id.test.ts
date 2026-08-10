import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseYoupassAssetId } from './parse-youpass-asset-id';

const VALID_ASSET_ID = '8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';

describe('parseYoupassAssetId', () => {
  it('parses the bare UUID out of a cms.youpass.vn asset URL', () => {
    assert.equal(
      parseYoupassAssetId(`https://cms.youpass.vn/assets/${VALID_ASSET_ID}`),
      VALID_ASSET_ID,
    );
  });

  it('accepts a trailing slash', () => {
    assert.equal(
      parseYoupassAssetId(`https://cms.youpass.vn/assets/${VALID_ASSET_ID}/`),
      VALID_ASSET_ID,
    );
  });

  it('accepts the http scheme', () => {
    assert.equal(
      parseYoupassAssetId(`http://cms.youpass.vn/assets/${VALID_ASSET_ID}`),
      VALID_ASSET_ID,
    );
  });

  it('returns null for a different host (not the trusted CMS asset host)', () => {
    assert.equal(
      parseYoupassAssetId(`https://evil.example.com/assets/${VALID_ASSET_ID}`),
      null,
    );
  });

  it('returns null when the path is missing the /assets/ prefix', () => {
    assert.equal(
      parseYoupassAssetId(`https://cms.youpass.vn/files/${VALID_ASSET_ID}`),
      null,
    );
  });

  it('returns null for an extra trailing path segment (schema drift signal)', () => {
    assert.equal(
      parseYoupassAssetId(`https://cms.youpass.vn/assets/${VALID_ASSET_ID}/thumbnail.png`),
      null,
    );
  });

  it('returns null for invalid characters (e.g. uppercase hex, schema drift signal)', () => {
    assert.equal(
      parseYoupassAssetId(`https://cms.youpass.vn/assets/${VALID_ASSET_ID.toUpperCase()}`),
      null,
    );
  });

  it('returns null for a malformed (too short) id', () => {
    assert.equal(
      parseYoupassAssetId('https://cms.youpass.vn/assets/8be0211a-4cea'),
      null,
    );
  });

  it('returns null for a completely unrelated string', () => {
    assert.equal(parseYoupassAssetId('not a url at all'), null);
  });
});
