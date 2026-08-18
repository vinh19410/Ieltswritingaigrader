import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { FeedbackModule } from '../feedback/feedback.module';
import { WritingQuestionCrawlerModule } from '../writing-question-crawler/writing-question-crawler.module';
import { WritingQuestionsModule } from '../writing-questions/writing-questions.module';
import {
  IMAGE_PIPELINE_FACTORY,
  type ImagePipelineFactory,
} from '../writing-question-crawler/crawl-writing-questions.service';
import {
  createImagePipeline,
  resolveImagePipelineConfig,
} from '../writing-question-crawler/image-watermark-pipeline';
import { AdminController } from './admin.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminQuestionLearningContentService } from './admin-question-learning-content.service';
import { AdminWritingQuestionsController } from './admin-writing-questions.controller';
import { AdminWritingQuestionsService } from './admin-writing-questions.service';

@Module({
  imports: [AuthModule, FeedbackModule, WritingQuestionCrawlerModule, WritingQuestionsModule],
  controllers: [AdminController, AdminWritingQuestionsController],
  providers: [
    AdminUsersService,
    AdminWritingQuestionsService,
    // GET/PATCH learning surfaces stay on AdminQuestionLearningContentService
    // (Mongo only, zero AI). WritingQuestionsModule is imported so the three
    // POST generate routes can inject the shared generator singletons — do
    // NOT re-provide those services here or in-flight dedupe splits.
    AdminQuestionLearningContentService,
    // Duplicated (not shared) from WritingQuestionCrawlerModule on purpose:
    // that module only `exports: [CrawlWritingQuestionsService]` — its own
    // IMAGE_PIPELINE_FACTORY provider is private to that module, so importing
    // WritingQuestionCrawlerModule above does NOT make it injectable here.
    // Re-declaring the same lazy-factory provider under the same DI token
    // (safe: Nest providers are module-scoped) keeps
    // AdminWritingQuestionsService.removeWatermark() download/upload using the
    // identical pipeline construction as the crawler (dewatermark itself uses
    // GPT Image 2, not magick). Lazy on purpose, matching
    // writing-question-crawler.module.ts: only reads R2_* env / builds the S3
    // client the first time the admin endpoint actually calls it, so the API
    // stays bootable without R2 env in dev/CI.
    {
      provide: IMAGE_PIPELINE_FACTORY,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): ImagePipelineFactory => () =>
        createImagePipeline(
          resolveImagePipelineConfig((key) => configService.get<string>(key)),
        ),
    },
  ],
})
export class AdminModule {}
