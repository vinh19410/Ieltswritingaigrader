import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { UserId } from '../auth/user-id.decorator';
import { SubscriptionService } from './subscription.service';

@UseGuards(AuthGuard)
@Controller('subscription')
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Get()
  async getSubscription(@UserId() userId: string) {
    return this.subscriptionService.getSubscription(userId);
  }

  @Patch()
  async toggleAutoRenew(
    @UserId() userId: string,
    @Body() body: { autoRenew: boolean },
  ) {
    await this.subscriptionService.toggleAutoRenew(userId, body.autoRenew);
    return { success: true };
  }

  @Post('cancel')
  async cancel(@UserId() userId: string) {
    await this.subscriptionService.cancel(userId);
    return { success: true };
  }

  @Get('transactions')
  async getTransactions(@UserId() userId: string) {
    return this.subscriptionService.getTransactionHistory(userId);
  }
}
