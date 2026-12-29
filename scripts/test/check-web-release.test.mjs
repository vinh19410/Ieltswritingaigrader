import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readEntryPath, waitForWebRelease } from '../check-web-release.mjs';

const ORIGIN = 'https://web.example.test';
const COMMIT = 'a'.repeat(40);
const ENTRY = '/assets/index-new.js';
const page = (entry) => `<script async src="https://gtag.example/js"></script><script type="module" crossorigin src="${entry}"></script>`;
const html = (entry, status = 200) => new Response(page(entry), { status, headers: { 'content-type': 'text/html' } });

/** What a server with the new release answers. */
function answerNew(path) {
  if (path === '/build-info.json') return Response.json({ commit: COMMIT });
  if (path === ENTRY) return new Response('', { headers: { 'content-type': 'text/javascript' } });
  if (path.startsWith('/assets/')) return html(ENTRY, 404);
  return html(ENTRY);
}

/** `answer(path, round)` may replace what the new release answers in one round of checks. */
async function wait(answer = () => undefined, options = {}) {
  let round = 1;
  const lines = [];
  const result = waitForWebRelease({
    origin: ORIGIN,
    commit: COMMIT,
    entry: ENTRY,
    passes: 3,
    attempts: 8,
    sleep: async () => { round += 1; },
    log: (line) => lines.push(line),
    fetchImpl: async (url, init) => {
      assert.equal(init.redirect, 'manual');
      assert.equal(init.cache, 'no-store');
      // An open connection stays on one server, so later rounds would prove nothing new.
      assert.equal(init.headers.connection, 'close');
      const path = url.slice(ORIGIN.length);
      return answer(path, round) ?? answerNew(path);
    },
    ...options,
  });
  return result.then(() => ({ round, lines }), (error) => ({ round, lines, error }));
}

test('reads the main file of a build, not other scripts', () => {
  assert.equal(readEntryPath(page(ENTRY)), ENTRY);
  assert.throws(() => readEntryPath('<div id="root"></div>'), /main file/);
});

test('accepts a release after several good rounds in a row', async () => {
  const { error, round } = await wait();
  assert.equal(error, undefined);
  assert.equal(round, 3);
});

test('starts counting again when another release answers in between', async () => {
  const { error, round } = await wait((path, at) => (at === 3 && path === '/' ? html('/assets/index-old.js') : undefined));
  assert.equal(error, undefined);
  assert.equal(round, 6);
});

test('survives a request that fails', async () => {
  const { error, round } = await wait((path, at) => {
    if (at === 1 && path === ENTRY) throw new TypeError('offline');
  });
  assert.equal(error, undefined);
  assert.equal(round, 4);
});

test('names the address in every error', async () => {
  const offline = await wait((path) => {
    if (path === '/sign-in') throw new TypeError('fetch failed');
  });
  assert.match(offline.error.message, /\/sign-in: fetch failed/);
  const challenge = await wait((path) => (path === '/' ? new Response('<title>Just a moment</title>') : undefined));
  assert.match(challenge.error.message, / \/: .*no main file/);
});

for (const [name, answer, reason] of [
  ['another commit', (path) => (path === '/build-info.json' ? Response.json({ commit: 'b'.repeat(40) }) : undefined), /build-info\.json/],
  ['no build-info.json', (path) => (path === '/build-info.json' ? html(ENTRY) : undefined), /build-info\.json/],
  ['the HTML of another release', (path) => (path === '/' ? html('/assets/index-old.js') : undefined), / \/ names another main file/],
  ['a page that answers 404', (path) => (path === '/sign-in' ? html(ENTRY, 404) : undefined), /\/sign-in answered 404/],
  ['a page with a parameter that answers 404', (path) => (path.startsWith('/shared/') ? html(ENTRY, 404) : undefined), /\/shared\/\S+ answered 404/],
  ['a page that redirects', (path) => (path === '/sign-in' ? new Response(null, { status: 302, headers: { location: '/' } }) : undefined), /answered 302/],
  ['a main file that is not JavaScript', (path) => (path === ENTRY ? html(ENTRY) : undefined), /index-new\.js/],
  ['a page in place of a missing file', (path) => (path.startsWith('/assets/') && path !== ENTRY ? html(ENTRY) : undefined), /missing file answered 200/],
]) {
  test(`never accepts ${name}`, async () => {
    const { error, round } = await wait(answer);
    assert.match(error?.message ?? 'accepted', reason);
    assert.equal(round, 8);
  });
}
