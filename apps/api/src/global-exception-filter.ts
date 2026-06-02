import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { ZodError } from 'zod';
import type { Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof ZodError) {
      throw exception;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown> = {
      ok: false,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'object') {
        body = { ok: false, ...exceptionResponse } as Record<string, unknown>;
      } else {
        body = { ok: false, message: exceptionResponse };
      }
    } else {
      Sentry.captureException(exception);
      this.logger.error('Unhandled exception', exception);
    }

    if (status >= 500 && !(exception instanceof HttpException)) {
      body.message = 'An unexpected error occurred';
    }

    response.status(status).json(body);
  }
}
