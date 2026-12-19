import 'reflect-metadata';
import * as Sentry from '@sentry/node';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ZodExceptionFilter } from './zod-exception-filter';
import { GlobalExceptionFilter } from './global-exception-filter';

async function bootstrap() {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV ?? 'development',
      tracesSampleRate: 0.1,
    });
  }

  // rawBody keeps the verbatim request body on req.rawBody for Svix signature
  // verification (Clerk webhook); @Body() consumers are unaffected.
  const app = await NestFactory.create(AppModule, { rawBody: true });

  const corsOrigin = process.env.CORS_ORIGIN;
  // wildcard + credentials is rejected by browsers; require explicit origins in prod
  const origin = corsOrigin
    ? corsOrigin.split(',').map((s) => s.trim())
    : ['http://localhost:9000', 'http://localhost:5173'];
  app.enableCors({
    origin,
    credentials: true,
    exposedHeaders: [
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      'X-RateLimit-Limit',
      'X-WriteBuddy-Maintenance',
      'Retry-After',
    ],
  });

  app.useGlobalFilters(new GlobalExceptionFilter(), new ZodExceptionFilter());
  const port = process.env.PORT ?? 9001;
  await app.listen(port);
  console.log(`API listening on http://localhost:${port}`);
}
bootstrap();
