export interface SentEmail {
  from: string;
  to: string;
  subject: string;
  html: string;
}

/** Error shaped like the ones the binding throws; the message quotes the recipient on purpose. */
export function sendError(code: string): Error {
  return Object.assign(new Error(`${code}: rejected for lan@example.com`), { code });
}

/** `send_email` binding that records messages and fails when `fail` returns an error. */
export function fakeEmailBinding(fail: (mail: SentEmail) => Error | null = () => null) {
  const sent: SentEmail[] = [];
  const binding = {
    send: async (message: unknown) => {
      const mail = message as SentEmail;
      const error = fail(mail);
      if (error) throw error;
      sent.push(mail);
      return { messageId: `mail_${sent.length}` };
    },
  } as unknown as SendEmail;
  return { binding, sent };
}
