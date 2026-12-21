import type { ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';
import type { AppEnv } from '../types';

const STATUS_ERROR_LABELS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
};

function labelForStatus(status: number): string {
  return STATUS_ERROR_LABELS[status] ?? 'Error';
}

interface ZodIssueLike {
  path: ReadonlyArray<PropertyKey>;
  message: string;
}

interface ZodErrorLike extends Error {
  issues: ReadonlyArray<ZodIssueLike>;
}

function isZodError(err: unknown): err is ZodErrorLike {
  if (err instanceof ZodError) return true;
  if (!(err instanceof Error) || err.name !== 'ZodError') return false;
  const candidate = err as { issues?: unknown };
  return Array.isArray(candidate.issues);
}

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof HTTPException) {
    const status = err.status;
    return c.json(
      {
        statusCode: status,
        message: err.message || labelForStatus(status),
        error: labelForStatus(status),
      },
      status,
    );
  }

  if (isZodError(err)) {
    const errors = err.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    }));
    return c.json(
      {
        statusCode: 400,
        message: errors[0]?.message ?? 'Validation failed',
        error: 'Bad Request',
        errors,
      },
      400,
    );
  }

  console.error('Unhandled worker error:', err instanceof Error ? err.message : String(err));
  return c.json(
    {
      statusCode: 500,
      message: 'Internal server error',
      error: 'Internal Server Error',
    },
    500,
  );
};

const MAX_NOT_FOUND_PATH_LENGTH = 200;

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) => {
  const rawPath = c.req.path;
  const safePath =
    rawPath.length > MAX_NOT_FOUND_PATH_LENGTH
      ? `${rawPath.slice(0, MAX_NOT_FOUND_PATH_LENGTH)}...`
      : rawPath;
  return c.json(
    {
      statusCode: 404,
      message: `Cannot ${c.req.method} ${safePath}`,
      error: 'Not Found',
    },
    404,
  );
};
