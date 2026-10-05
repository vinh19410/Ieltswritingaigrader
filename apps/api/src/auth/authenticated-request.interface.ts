import type { Request } from 'express';
import type { AdminRole } from '@writebuddy/contracts';

export interface QuotaReservation {
  cost: number;
  dateKey: string;
  reserved: true;
}

export interface AuthenticatedRequest extends Request {
  userId: string;
  quotaReservation?: QuotaReservation;
  /** Set by AdminGuard after role resolution; absent when the guard did not run. */
  adminRole?: AdminRole;
}
