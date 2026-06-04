import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { paymentConfig } from '../config/payment-config';
import { NotificationService } from './notification.service';

@Module({
  imports: [ConfigModule.forFeature(paymentConfig)],
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationModule {}
