import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ZodExceptionFilter } from './zod-exception-filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: '*' });
  app.useGlobalFilters(new ZodExceptionFilter());
  const port = process.env.PORT ?? 9001;
  await app.listen(port);
  console.log(`API listening on http://localhost:${port}`);
}
bootstrap();
