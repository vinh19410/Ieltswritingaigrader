import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { QuotaService } from '../quota/quota.service';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';

@Catch(HttpException)
@Injectable()
export class ReleaseReservedQuotaOnErrorFilter implements ExceptionFilter {
  constructor(private readonly quotaService: QuotaService) {}

  async catch(exception: HttpException, host: ArgumentsHost): Promise<void> {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<AuthenticatedRequest>();
    const response = ctx.getResponse<Response>();
    const reservation = request.quotaReservation;

    if (reservation) {
      await this.quotaService.releaseSlots(request.userId, reservation.cost, reservation.dateKey);
      request.quotaReservation = undefined;
    }

    const exceptionResponse = exception.getResponse();
    const body = typeof exceptionResponse === 'object'
      ? { ok: false, ...exceptionResponse as Record<string, unknown> }
      : { ok: false, message: exceptionResponse };

    response.status(exception.getStatus()).json(body);
  }
}
