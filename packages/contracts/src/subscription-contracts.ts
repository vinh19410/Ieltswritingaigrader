export type SubscriptionStatus = 'active' | 'cancelled' | 'expired';

export interface SubscriptionResponse {
  tier: string;
  period: 'monthly' | 'yearly';
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  status: SubscriptionStatus;
}

export interface TransactionResponse {
  id: string;
  amount: number;
  orderCode: string;
  transactionDate: string;
  bankGateway: string;
}
