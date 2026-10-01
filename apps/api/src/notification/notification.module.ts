import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { paymentConfig } from '../config/payment-config';
import { discordConfig } from '../config/discord-config';
import { NotificationService } from './notification.service';
import {
  ClerkWebhookController,
  CLERK_WEBHOOK_VERIFIER,
  createClerkWebhookVerifier,
} from './clerk-webhook.controller';

@Module({
  imports: [ConfigModule.forFeature(paymentConfig), ConfigModule.forFeature(discordConfig)],
  controllers: [ClerkWebhookController],
  providers: [
    NotificationService,
    {
      provide: CLERK_WEBHOOK_VERIFIER,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        createClerkWebhookVerifier(configService.get<string>('CLERK_WEBHOOK_SECRET', '')),
    },
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
