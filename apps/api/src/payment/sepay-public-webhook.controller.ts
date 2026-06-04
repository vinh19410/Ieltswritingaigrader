import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PaymentService } from './payment.service';
import { sepayWebhookSchema } from './dto/sepay-webhook.schema';

@Controller('sepay-payment')
export class SepayPublicWebhookController {
  constructor(private readonly paymentService: PaymentService) {}

  @SkipThrottle()
  @Post()
  async handleWebhook(@Body() body: unknown) {
    const result = sepayWebhookSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException('Invalid payload');
    }

    return this.paymentService.handleWebhook(result.data);
  }
}
