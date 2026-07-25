import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildGradingPdfObjectKey,
  buildGradingPdfPublicUrl,
  isValidGradingPdfObjectKey,
} from './grading-pdf-object-key';

test('builds an unguessable key inside the report prefix', () => {
  const key = buildGradingPdfObjectKey('68a1f0c4e5d6a7b8c9d0e1f2');

  assert.match(key, /^grading-pdfs\/68a1f0c4e5d6a7b8c9d0e1f2\/[0-9a-f-]{36}\.pdf$/);
  assert.ok(isValidGradingPdfObjectKey(key));
});

test('produces a different key on every call', () => {
  const first = buildGradingPdfObjectKey('scope-1');
  const second = buildGradingPdfObjectKey('scope-1');

  assert.notEqual(first, second);
});

test('strips characters that could escape the prefix', () => {
  const key = buildGradingPdfObjectKey('../../etc/passwd');

  assert.ok(key.startsWith('grading-pdfs/etcpasswd/'));
  assert.ok(isValidGradingPdfObjectKey(key));
});

test('rejects a scope id with no key-safe characters', () => {
  assert.throws(() => buildGradingPdfObjectKey('///'), /key-safe/);
});

test('rejects keys outside the report prefix', () => {
  assert.equal(isValidGradingPdfObjectKey('other/abc/1234abcd.pdf'), false);
  assert.equal(isValidGradingPdfObjectKey('grading-pdfs/abc/1234abcd.txt'), false);
});

test('joins the public base url without doubling the slash', () => {
  const key = 'grading-pdfs/abc/1234abcd-0000-0000-0000-00000000abcd.pdf';

  assert.equal(
    buildGradingPdfPublicUrl('https://pdf.example.com/', key),
    `https://pdf.example.com/${key}`,
  );
  assert.equal(
    buildGradingPdfPublicUrl('https://pdf.example.com', key),
    `https://pdf.example.com/${key}`,
  );
});
