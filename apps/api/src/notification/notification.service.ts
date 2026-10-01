import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { createClerkClient } from '@clerk/backend';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import {
  paymentReceiptTemplate,
  renewalReminderTemplate,
  gradingReportEmailTemplate,
} from './email-templates';
import type { GradingReportBreakdownItem } from './grading-report-email-template';

export interface GradingReportEmailInput {
  to: string;
  mode: 'single' | 'full-test';
  overallBand?: number;
  exportedAtIso: string;
  breakdown?: GradingReportBreakdownItem[];
  /** Absolute https link to the durable in-app result the CTA opens. */
  resultUrl: string;
}

export interface GradingReportEmailResult {
  messageId: string;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private readonly resend: Resend;
  private readonly fromEmail: string;
  private readonly clerkClient: ReturnType<typeof createClerkClient>;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
  ) {
    const resendApiKey = this.configService.get<string>('payment.resend.apiKey', '');
    this.resend = new Resend(resendApiKey);
    this.fromEmail = this.configService.get<string>('payment.resend.fromEmail', 'noreply@writebuddy.vn');
    this.clerkClient = createClerkClient({
      secretKey: this.configService.getOrThrow<string>('CLERK_SECRET_KEY'),
    });
  }

  private async getUserEmail(clerkId: string): Promise<string | null> {
    try {
      const user = await this.clerkClient.users.getUser(clerkId);
      return user.emailAddresses?.[0]?.emailAddress ?? null;
    } catch (err) {
      this.logger.warn(`Failed to fetch email for user ${clerkId}`);
      return null;
    }
  }

  async sendPaymentReceipt(
    userId: string,
    order: { amount: number; orderCode: string; tier: string; period: string },
  ): Promise<void> {
    const email = await this.getUserEmail(userId);
    if (!email) return;

    await this.resend.emails
      .send({
        from: this.fromEmail,
        to: email,
        subject: `WriteBuddy — Xác nhận thanh toán ${order.orderCode}`,
        html: paymentReceiptTemplate(order),
      })
      .catch((err) => this.logger.error('Receipt email failed', err));
  }

  async sendRenewalReminder(userId: string, endDate: Date): Promise<void> {
    const email = await this.getUserEmail(userId);
    if (!email) return;

    await this.db.collection('users').updateOne(
      { clerkId: userId },
      { $set: { renewalReminderAt: new Date() } },
      { upsert: true },
    );

    await this.resend.emails
      .send({
        from: this.fromEmail,
        to: email,
        subject: 'WriteBuddy — Gói Premium sắp hết hạn',
        html: renewalReminderTemplate(endDate),
      })
      .catch((err) => this.logger.error('Reminder email failed', err));
  }

  async clearRenewalFlag(userId: string): Promise<void> {
    await this.db.collection('users').updateOne(
      { clerkId: userId },
      { $unset: { renewalReminderAt: '' } },
    );
  }

  /** Fails closed: returns null unless Clerk reports the primary email as verified. */
  async getVerifiedPrimaryEmail(clerkId: string): Promise<string | null> {
    try {
      const user = await this.clerkClient.users.getUser(clerkId);
      const primary = user.emailAddresses?.find((email) => email.id === user.primaryEmailAddressId);
      if (!primary || primary.verification?.status !== 'verified') return null;
      return primary.emailAddress;
    } catch (err) {
      this.logger.warn(`Failed to resolve verified primary email for user ${clerkId}`, err);
      return null;
    }
  }

  /**
   * Sends a plain-text ops notification to the Discord incoming webhook (the
   * same channel as deploy notifications). Best-effort: never throws. Unset
   * URL skips with an info log; non-2xx and network failures log an error
   * (status code only — never the URL); success logs one info line. Mentions
   * are suppressed via `allowed_mentions` so hostile message content cannot
   * ping the ops channel.
   */
  async sendDiscordMessage(content: string): Promise<void> {
    const webhookUrl = this.configService.get<string>('discord.webhookUrl', '');
    if (!webhookUrl) {
      this.logger.log('Discord notification skipped (DISCORD_WEBHOOK_URL unset)');
      return;
    }

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) {
        // Release the connection back to the pool instead of leaking it on early return.
        await res.body?.cancel().catch(() => undefined);
        this.logger.error(`Discord notification failed (status=${res.status})`);
        return;
      }
      this.logger.log('Discord notification sent');
    } catch (err) {
      // Error name only: fetch's message can echo the webhook URL (e.g. "Failed to parse URL from ..."), which embeds the token.
      this.logger.error(`Discord notification failed (${(err as Error).name})`);
    }
  }

  /**
   * Sends the grading report email with a CTA linking to the durable in-app result. No PDF is
   * attached or linked. Unlike the other notification methods above, this awaits and rethrows on
   * failure so the caller can decide how to handle it instead of silently reporting success.
   */
  async sendGradingReport(input: GradingReportEmailInput): Promise<GradingReportEmailResult> {
    if (!/^https:\/\//i.test(input.resultUrl)) {
      throw new Error('Grading report resultUrl must be an https URL');
    }

    const { data, error } = await this.resend.emails.send({
      from: this.fromEmail,
      to: input.to,
      subject: 'WriteBuddy — Báo cáo chấm điểm IELTS Writing',
      html: gradingReportEmailTemplate({
        mode: input.mode,
        overallBand: input.overallBand,
        exportedAtIso: input.exportedAtIso,
        breakdown: input.breakdown,
        resultUrl: input.resultUrl,
      }),
    });

    if (error || !data?.id) {
      const message = error?.message ?? 'Resend returned no message id';
      throw new Error(`Grading report email failed: ${message}`);
    }

    this.logger.log(`Grading report email sent (messageId=${data.id})`);
    return { messageId: data.id };
  }
}
