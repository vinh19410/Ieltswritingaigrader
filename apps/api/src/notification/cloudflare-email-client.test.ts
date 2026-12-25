import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import { CloudflareEmailClient } from './cloudflare-email-client';

const CONFIG = { accountId: 'acc-1', apiToken: 'secret-token', from: 'noreply@writebuddy.io.vn' };
const EMAIL = { to: 'lan@example.com', subject: 'Chào', html: '<p>Xin chào</p>' };

function mockFetch(respond: () => Response | Promise<Response>) {
  return mock.method(globalThis, 'fetch', async () => respond());
}

const accepted = (result: Record<string, unknown> = {}) =>
  Response.json({
    success: true,
    errors: [],
    result: {
      message_id: '<m1@writebuddy.io.vn>',
      delivered: [EMAIL.to],
      permanent_bounces: [],
      queued: [],
      suppressed_recipients: [],
      ...result,
    },
  });

describe('CloudflareEmailClient', () => {
  afterEach(() => mock.restoreAll());

  it('posts the email to the account endpoint and returns the message id', async () => {
    const fetchMock = mockFetch(() => accepted());

    const result = await new CloudflareEmailClient(CONFIG).send(EMAIL);

    assert.deepEqual(result, { messageId: '<m1@writebuddy.io.vn>' });
    const [url, init] = fetchMock.mock.calls[0]!.arguments as unknown as [string, RequestInit];
    assert.equal(url, 'https://api.cloudflare.com/client/v4/accounts/acc-1/email/sending/send');
    assert.equal(init.method, 'POST');
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer secret-token');
    assert.deepEqual(JSON.parse(String(init.body)), { from: CONFIG.from, ...EMAIL });
  });

  it('treats a queued recipient as accepted', async () => {
    mockFetch(() => accepted({ delivered: [], queued: [EMAIL.to] }));
    await assert.doesNotReject(() => new CloudflareEmailClient(CONFIG).send(EMAIL));
  });

  it('names every missing credential at construction', () => {
    assert.throws(
      () => new CloudflareEmailClient({ ...CONFIG, accountId: '', apiToken: ' ' }),
      /CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_EMAIL_API_TOKEN/,
    );
  });

  const failures: Array<[string, () => Response | Promise<Response>, RegExp]> = [
    [
      'an HTTP error',
      () =>
        Response.json(
          { success: false, errors: [{ code: 10204, message: 'lan@example.com' }], result: null },
          { status: 403 },
        ),
      /status=403, codes=10204/,
    ],
    [
      'success=false on HTTP 200',
      () => Response.json({ success: false, errors: [], result: null }),
      /status=200, codes=none/,
    ],
    ['a non-JSON body', () => new Response('<html>', { status: 502 }), /status=502/],
    ['a bounced recipient', () => accepted({ permanent_bounces: [EMAIL.to] }), /not delivered/],
    ['a suppressed recipient', () => accepted({ suppressed_recipients: [EMAIL.to] }), /not delivered/],
    ['a missing message id', () => accepted({ message_id: undefined }), /no message id/],
    [
      'a network failure',
      () => Promise.reject(new TypeError('secret-token lan@example.com')),
      /request failed \(TypeError\)/,
    ],
  ];

  for (const [name, respond, expected] of failures) {
    it(`throws on ${name} without leaking the token or recipient`, async () => {
      mockFetch(respond);
      await assert.rejects(
        () => new CloudflareEmailClient(CONFIG).send(EMAIL),
        (err: Error) => {
          assert.match(err.message, expected);
          assert.doesNotMatch(err.message, /secret-token|lan@example\.com/);
          return true;
        },
      );
    });
  }
});
