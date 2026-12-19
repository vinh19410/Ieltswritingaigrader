import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Headers,
  UseGuards,
  Sse,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Observable, of } from 'rxjs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { PaymentService } from './payment.service';
import { PaymentEventService } from './payment-event.service';
import { sepayWebhookSchema } from './dto/sepay-webhook.schema';
import { ConfigService } from '@nestjs/config';
import type { CreateOrderRequest } from '@writebuddy/contracts';

interface SseMessage {
  data: string;
}

@Controller('payment')
export class PaymentController {
  private readonly webhookKey: string;

  constructor(
    private readonly paymentService: PaymentService,
    private readonly eventService: PaymentEventService,
    private readonly configService: ConfigService,
  ) {
    this.webhookKey = (this.configService.get<string>('payment.sepay.webhookKey', '') ?? '').trim();
  }

  @UseGuards(AuthGuard)
  @Post('orders')
  async createOrder(
    @UserId() userId: string,
    @Body() body: CreateOrderRequest,
  ) {
    return this.paymentService.createOrder(userId, body.tier, body.period);
  }

  @UseGuards(AuthGuard)
  @Get('orders/:id')
  async getOrder(@UserId() userId: string, @Param('id') id: string) {
    return this.paymentService.getOrder(userId, id);
  }

  @UseGuards(AuthGuard)
  @Post('orders/:id/cancel')
  async cancelOrder(@UserId() userId: string, @Param('id') id: string) {
    await this.paymentService.cancelOrder(userId, id);
    return { success: true };
  }

  @UseGuards(AuthGuard)
  @Sse('orders/:id/stream')
  async streamOrderStatus(
    @UserId() userId: string,
    @Param('id') id: string,
  ): Promise<Observable<SseMessage>> {
    const order = await this.paymentService.getOrder(userId, id);
    if (!order) throw new NotFoundException();

    if (order.status !== 'pending') {
      const event = order.status === 'completed' ? 'payment_confirmed' : order.status;
      return of({ data: JSON.stringify({ event }) });
    }

    return this.eventService.subscribe(id, () =>
      this.paymentService.getOrderStatus(id),
    );
  }

  @SkipThrottle()
  @Post('webhook/sepay')
  async handleSepayWebhook(
    @Headers('authorization') auth: string | undefined,
    @Body() body: unknown,
  ) {
    if (this.webhookKey.length === 0) {
      throw new UnauthorizedException();
    }

    const expectedDigest = createHash('sha256')
      .update(`Apikey ${this.webhookKey}`, 'utf8')
      .digest();
    const receivedDigest = createHash('sha256')
      .update(typeof auth === 'string' ? auth : '', 'utf8')
      .digest();

    if (!timingSafeEqual(expectedDigest, receivedDigest)) {
      throw new UnauthorizedException();
    }

    const result = sepayWebhookSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException('Invalid payload');
    }

    return this.paymentService.handleWebhook(result.data);
  }
}
