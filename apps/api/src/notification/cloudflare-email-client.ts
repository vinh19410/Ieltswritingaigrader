const API_BASE_URL = 'https://api.cloudflare.com/client/v4';
const SEND_TIMEOUT_MS = 10_000;

export interface CloudflareEmailConfig {
  accountId: string;
  apiToken: string;
  from: string;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
}

interface SendResponseBody {
  success?: boolean;
  errors?: Array<{ code?: number }>;
  result?: {
    message_id?: string;
    permanent_bounces?: string[];
    suppressed_recipients?: string[];
  } | null;
}

/**
 * Sends mail through the Cloudflare Email Service REST API.
 *
 * Missing credentials throw at construction, so a deploy without them fails its health
 * check instead of booting and losing every email. `send` throws unless Cloudflare accepts
 * the message for the recipient. Errors carry only HTTP status and numeric codes, never the
 * token or the recipient.
 */
export class CloudflareEmailClient {
  private readonly config: CloudflareEmailConfig;

  constructor(config: CloudflareEmailConfig) {
    const accountId = config.accountId.trim();
    const apiToken = config.apiToken.trim();
    const missing = [
      !accountId && 'CLOUDFLARE_ACCOUNT_ID',
      !apiToken && 'CLOUDFLARE_EMAIL_API_TOKEN',
    ].filter(Boolean);
    if (missing.length > 0) {
      throw new Error(`Email is not configured: missing ${missing.join(', ')}`);
    }
    this.config = { accountId, apiToken, from: config.from.trim() };
  }

  async send(email: OutgoingEmail): Promise<{ messageId: string }> {
    let res: Response;
    let body: SendResponseBody | null;
    try {
      res = await fetch(
        `${API_BASE_URL}/accounts/${encodeURIComponent(this.config.accountId)}/email/sending/send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.apiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: this.config.from,
            to: email.to,
            subject: email.subject,
            html: email.html,
          }),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        },
      );
      const text = await res.text();
      body = parseBody(text);
    } catch (err) {
      throw new Error(`Cloudflare email request failed (${err instanceof Error ? err.name : 'Error'})`);
    }

    if (!res.ok || !body?.success) {
      const codes = (body?.errors ?? [])
        .map((error) => error.code)
        .filter((code) => typeof code === 'number');
      throw new Error(
        `Cloudflare email rejected (status=${res.status}, codes=${codes.join(',') || 'none'})`,
      );
    }
    // One recipient per send, so any entry here means this email will not arrive.
    if (body.result?.permanent_bounces?.length || body.result?.suppressed_recipients?.length) {
      throw new Error('Cloudflare email not delivered (recipient bounced or suppressed)');
    }
    if (!body.result?.message_id) {
      throw new Error('Cloudflare email returned no message id');
    }
    return { messageId: body.result.message_id };
  }
}

function parseBody(text: string): SendResponseBody | null {
  try {
    return JSON.parse(text) as SendResponseBody;
  } catch {
    return null;
  }
}
