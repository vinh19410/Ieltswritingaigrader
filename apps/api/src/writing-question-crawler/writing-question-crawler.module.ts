// Provides `CrawlWritingQuestionsService` for both the admin manual scan
// endpoint and the manual CLI command. `DatabaseModule` is `@Global` (see
// database.module.ts) so `MONGO_CLIENT` and `ConfigService` are already
// injectable app-wide; the explicit import here just documents the
// dependency and matches how `CommandsModule` imports it.

import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import {
  CrawlWritingQuestionsService,
  IMAGE_PIPELINE_FACTORY,
  type ImagePipelineFactory,
} from './crawl-writing-questions.service';
import { createImagePipeline, resolveImagePipelineConfig } from './image-watermark-pipeline';

@Module({
  imports: [DatabaseModule],
  providers: [
    CrawlWritingQuestionsService,
    {
      provide: IMAGE_PIPELINE_FACTORY,
      inject: [ConfigService],
      // Lazy on purpose: this factory function is constructed eagerly at
      // module init (cheap, a closure), but it only reads R2_* env / builds
      // the S3 client the first time it's actually CALLED — i.e. once
      // enrich-with-r2-images.ts finds a YouPass image to process. This is
      // what keeps the API bootable without R2 env in dev/CI.
      useFactory: (configService: ConfigService): ImagePipelineFactory => () =>
        createImagePipeline(
          resolveImagePipelineConfig((key) => configService.get<string>(key)),
        ),
    },
  ],
  exports: [CrawlWritingQuestionsService],
})
export class WritingQuestionCrawlerModule {}
