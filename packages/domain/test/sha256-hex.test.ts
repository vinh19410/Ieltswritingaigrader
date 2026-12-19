import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { sha256Hex } from '../src/crypto/sha256-hex.js';
import { createSampleSourceHash } from '../src/ielts-writing-framework/sample-source-identity.js';

function nodeSha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

describe('sha256Hex (pure JS FIPS 180-4)', () => {
  it('matches node:crypto bit-for-bit on empty, ASCII, Vietnamese UTF-8, emoji, and multi-block inputs', () => {
    const cases: string[] = [
      '',
      'abc',
      'a'.repeat(55),
      'a'.repeat(56),
      'a'.repeat(63),
      'a'.repeat(64),
      'a'.repeat(128),
      'WriteBuddy IELTS Writing AI Grader — Tiếng Việt có dấu đầy đủ ăâđêôơư!',
      '🚀✍️📊 Band 8.5 🎯🎉 — multi-byte emoji surrogate pairs',
      'The quick brown fox jumps over the lazy dog. '.repeat(120),
    ];

    for (const input of cases) {
      assert.equal(sha256Hex(input), nodeSha256Hex(input), `Mismatch for input len=${input.length}`);
    }

    // Direct Uint8Array bytes including all byte values 0..255
    const rawBytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    assert.equal(sha256Hex(rawBytes), nodeSha256Hex(rawBytes));
  });

  it('produces identical createSampleSourceHash digest to node:crypto SHA-256', () => {
    const input = {
      task: 'task1' as const,
      type: 'Bar Chart',
      prompt: '  The chart shows   sales in Việt Nam   from 2010 to 2020. ',
      imageUrl: ' https://cdn.writebuddy.io.vn/q1.png ',
      writingGuide: { sections: [{ kind: 't1-overview', overviewHint: 'Xu hướng tăng mạnh 📈' }] },
      collocationSuggestions: { groups: [{ topic: 'Trend', items: ['rise sharply'] }] },
      visualInventory: { labels: ['2010', '2020'], figures: ['45%', '80%'] },
    };

    const expectedPayload = {
      task: 'task1',
      type: 'bar chart',
      prompt: 'The chart shows sales in Việt Nam from 2010 to 2020.',
      imageUrl: 'https://cdn.writebuddy.io.vn/q1.png',
      writingGuideDigest: nodeSha256Hex(JSON.stringify(input.writingGuide)),
      collocationDigest: nodeSha256Hex(JSON.stringify(input.collocationSuggestions)),
      visualInventoryDigest: nodeSha256Hex(JSON.stringify(input.visualInventory)),
    };

    assert.equal(createSampleSourceHash(input), nodeSha256Hex(JSON.stringify(expectedPayload)));
  });
});
