import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { NotificationModule } from '../notification/notification.module';
import { paymentConfig } from '../config/payment-config';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { PaymentEventService } from './payment-event.service';

@Module({
  imports: [
    ConfigModule.forFeature(paymentConfig),
    AuthModule,
    forwardRef(() => SubscriptionModule),
    NotificationModule,
  ],
  controllers: [PaymentController],
  providers: [PaymentService, PaymentEventService],
  exports: [PaymentService, PaymentEventService],
})
export class PaymentModule {}
