export type OrderStatus = 'pending' | 'completed' | 'expired' | 'cancelled';
export type OrderPeriod = 'monthly' | 'yearly';

export interface CreateOrderRequest {
  tier: 'student';
  period: OrderPeriod;
}

export interface CreateOrderResponse {
  orderId: string;
  orderCode: string;
  qrUrl: string;
  amount: number;
  expiresAt: string;
}

export interface OrderStatusResponse {
  status: OrderStatus;
  completedAt?: string;
}
