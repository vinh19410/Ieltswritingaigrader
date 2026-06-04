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

  const app = await NestFactory.create(AppModule);

  const corsOrigin = process.env.CORS_ORIGIN;
  const origin = corsOrigin
    ? corsOrigin.split(',').map((s) => s.trim())
    : '*';
  app.enableCors({
    origin,
    credentials: true,
    exposedHeaders: ['X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  });

  app.useGlobalFilters(new GlobalExceptionFilter(), new ZodExceptionFilter());
  const port = process.env.PORT ?? 9001;
  await app.listen(port, '0.0.0.0');
  console.log(`API listening on http://localhost:${port}`);
}
bootstrap();
