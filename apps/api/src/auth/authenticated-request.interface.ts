import type { Request } from 'express';

export interface QuotaReservation {
  cost: number;
  dateKey: string;
  reserved: true;
}

export interface AuthenticatedRequest extends Request {
  userId: string;
  quotaReservation?: QuotaReservation;
}
