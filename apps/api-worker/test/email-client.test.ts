import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailTransientError, sendEmail } from '../src/services/email-client';
import { fakeEmailBinding, sendError } from './email-test-helpers';

const MAIL = { to: 'lan@example.com', subject: 'Chào', html: '<p>Xin chào</p>' };
const EMAIL_FROM = 'noreply@writebuddy.io.vn';

describe('sendEmail', () => {
  const logs: string[] = [];

  beforeEach(() => {
    logs.length = 0;
    for (const level of ['info', 'warn', 'error', 'log'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logs.push(args.map(String).join(' '));
      });
    }
  });

  afterEach(() => vi.restoreAllMocks());

  it('sends from EMAIL_FROM and returns the message id', async () => {
    const { binding, sent } = fakeEmailBinding();
    await expect(sendEmail(MAIL, { EMAIL: binding, EMAIL_FROM: ` ${EMAIL_FROM} ` })).resolves.toEqual({
      status: 'sent',
      messageId: 'mail_1',
    });
    expect(sent).toEqual([{ from: EMAIL_FROM, ...MAIL }]);
  });

  it('stays off with a warning when the environment sets no sender or has no binding', async () => {
    const { binding, sent } = fakeEmailBinding();
    await expect(sendEmail(MAIL, { EMAIL: binding, EMAIL_FROM: ' ' })).resolves.toEqual({ status: 'skipped' });
    await expect(sendEmail(MAIL, { EMAIL_FROM })).resolves.toEqual({ status: 'skipped' });
    expect(sent).toHaveLength(0);
    expect(logs).toHaveLength(2);
  });

  it('keeps the message for retry when EMAIL_FROM is not a bare address', async () => {
    const { binding, sent } = fakeEmailBinding();
    await expect(
      sendEmail(MAIL, { EMAIL: binding, EMAIL_FROM: `WriteBuddy <${EMAIL_FROM}>` }),
    ).rejects.toMatchObject({ code: 'invalid_email_from', retryDelaySeconds: 60 });
    expect(sent).toHaveLength(0);
  });

  it.each([
    ['E_RECIPIENT_SUPPRESSED', sendError('E_RECIPIENT_SUPPRESSED')],
    ['E_DELIVERY_FAILED', sendError('E_DELIVERY_FAILED')],
    ['E_HEADER_NOT_ALLOWED', sendError('E_HEADER_NOT_ALLOWED')],
    ['TypeError', new TypeError('lan@example.com is malformed')],
  ])('reports %s as permanent without quoting the recipient', async (code, error) => {
    const { binding } = fakeEmailBinding(() => error);
    await expect(sendEmail(MAIL, { EMAIL: binding, EMAIL_FROM })).resolves.toEqual({
      status: 'permanent_error',
      code,
    });
    expect(logs.join('\n')).toContain(code);
    expect(logs.join('\n')).not.toContain('lan@example.com');
  });

  it.each([
    ['E_RATE_LIMIT_EXCEEDED', sendError('E_RATE_LIMIT_EXCEEDED'), 60],
    ['E_INTERNAL_SERVER_ERROR', sendError('E_INTERNAL_SERVER_ERROR'), 60],
    // An operator can fix these, so the message must survive until then.
    ['E_SENDER_DOMAIN_NOT_CONFIGURED', sendError('E_SENDER_DOMAIN_NOT_CONFIGURED'), 60],
    ['E_RECIPIENT_PLAN_RESTRICTED', sendError('E_RECIPIENT_PLAN_RESTRICTED'), 60],
    ['E_DAILY_LIMIT_EXCEEDED', sendError('E_DAILY_LIMIT_EXCEEDED'), 21_600],
    ['unknown', new Error('socket closed for lan@example.com'), 60],
  ])('throws a retryable error for %s', async (code, error, retryDelaySeconds) => {
    const { binding } = fakeEmailBinding(() => error);
    const failure = await sendEmail(MAIL, { EMAIL: binding, EMAIL_FROM }).catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(EmailTransientError);
    expect(failure).toMatchObject({ code, retryDelaySeconds });
    expect((failure as Error).message).not.toContain('lan@example.com');
  });
});
