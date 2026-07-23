import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateMultimodalSource } from './multimodal-source-policy';

describe('validateMultimodalSource', () => {
  it('accepts bounded HTTPS URLs from configured hosts', () => {
    const result = validateMultimodalSource('https://cdn.example.com/task1/chart.png', {
      allowedHosts: ['cdn.example.com'],
    });

    assert.equal(result.ok, true);
  });

  it('rejects non-HTTPS, private hosts, untrusted hosts, and oversized prompts', () => {
    assert.equal(validateMultimodalSource('http://cdn.example.com/a.png').ok, false);
    assert.equal(validateMultimodalSource('https://127.0.0.1/a.png').ok, false);
    assert.equal(validateMultimodalSource('https://evil.example/a.png', { allowedHosts: ['cdn.example.com'] }).ok, false);
    assert.equal(validateMultimodalSource(`https://cdn.example.com/${'a'.repeat(3000)}`).ok, false);
  });
});
