import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { createClerkClient } from '@clerk/backend';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { paymentReceiptTemplate, renewalReminderTemplate } from './email-templates';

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
        subject: 'WriteBuddy — Gói Student sắp hết hạn',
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
}
