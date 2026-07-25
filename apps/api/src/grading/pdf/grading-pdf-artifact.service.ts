import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnsureGradingPdfResponse, GradingPdfScope } from '@writebuddy/contracts';
import { Db } from 'mongodb';
import pLimit from 'p-limit';
import { GradingPdfConfig } from '../../config/grading-pdf-config';
import { MONGO_DB } from '../../database/database.constants';
import { buildGradingPdfObjectKey } from './grading-pdf-object-key';
import { isPdfBuffer, renderGradingPdfBytes } from './grading-pdf-renderer';
import { GradingPdfSourceService } from './grading-pdf-source.service';
import { GradingPdfStorageService } from './grading-pdf-storage.service';

/** Bump when the template changes so existing artifacts are re-rendered instead of reused. */
export const GRADING_PDF_TEMPLATE_VERSION = 1;

export interface GradingPdfArtifact {
  scopeType: GradingPdfScope['scopeType'];
  scopeId: string;
  userId: string;
  templateVersion: number;
  status: 'ready' | 'failed';
  r2Key?: string;
  publicUrl?: string;
  byteSize?: number;
  failureReason?: string;
  expiresAt?: Date;
  updatedAt: Date;
}

@Injectable()
export class GradingPdfArtifactService {
  private readonly logger = new Logger(GradingPdfArtifactService.name);
  private readonly artifacts;
  private readonly config: GradingPdfConfig;
  private readonly renderLimit: ReturnType<typeof pLimit>;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    configService: ConfigService,
    private readonly source: GradingPdfSourceService,
    private readonly storage: GradingPdfStorageService,
  ) {
    this.config = configService.getOrThrow<GradingPdfConfig>('gradingPdf');
    this.artifacts = this.db.collection('grading_pdf_artifacts');
    // Rendering is CPU-bound and shares the event loop with request handling, so it stays capped.
    this.renderLimit = pLimit(Math.max(1, this.config.renderConcurrency));

    void this.artifacts
      .createIndex({ scopeType: 1, scopeId: 1, templateVersion: 1 }, { unique: true })
      .catch((err) => this.logger.warn('Failed to ensure grading_pdf_artifacts index', err));
  }

  isEnabled(): boolean {
    return this.storage.isEnabled();
  }

  async findReady(userId: string, scope: GradingPdfScope): Promise<string | null> {
    const existing = await this.artifacts.findOne({
      scopeType: scope.scopeType,
      scopeId: scope.scopeId,
      templateVersion: GRADING_PDF_TEMPLATE_VERSION,
      userId,
      status: 'ready',
    });

    return existing?.publicUrl ?? null;
  }

  /** Returns the cached URL when one exists, otherwise renders and uploads a fresh report. */
  async ensure(userId: string, scope: GradingPdfScope): Promise<EnsureGradingPdfResponse> {
    if (!this.isEnabled()) {
      return { status: 'failed' };
    }

    const cached = await this.findReady(userId, scope);
    if (cached) {
      return { status: 'ready', publicUrl: cached };
    }

    try {
      const publicUrl = await this.renderLimit(() => this.renderAndStore(userId, scope));
      return { status: 'ready', publicUrl };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown render failure';
      this.logger.error(
        `Grading PDF render failed for ${scope.scopeType}:${scope.scopeId} — ${reason}`,
      );
      await this.recordFailure(userId, scope, reason);
      throw err;
    }
  }

  private async renderAndStore(userId: string, scope: GradingPdfScope): Promise<string> {
    const document = await this.source.buildDocument(userId, scope);
    const bytes = await renderGradingPdfBytes(document);

    if (!isPdfBuffer(bytes)) {
      throw new Error('Renderer produced bytes that are not a PDF');
    }

    const objectKey = buildGradingPdfObjectKey(scope.scopeId);
    const publicUrl = await this.storage.upload(objectKey, bytes);

    await this.artifacts.updateOne(
      {
        scopeType: scope.scopeType,
        scopeId: scope.scopeId,
        templateVersion: GRADING_PDF_TEMPLATE_VERSION,
      },
      {
        $set: {
          userId,
          status: 'ready',
          r2Key: objectKey,
          publicUrl,
          byteSize: bytes.byteLength,
          expiresAt: this.expiryDate(),
          updatedAt: new Date(),
        },
        $unset: { failureReason: '' },
      },
      { upsert: true },
    );

    return publicUrl;
  }

  private async recordFailure(
    userId: string,
    scope: GradingPdfScope,
    failureReason: string,
  ): Promise<void> {
    await this.artifacts
      .updateOne(
        {
          scopeType: scope.scopeType,
          scopeId: scope.scopeId,
          templateVersion: GRADING_PDF_TEMPLATE_VERSION,
        },
        { $set: { userId, status: 'failed', failureReason, updatedAt: new Date() } },
        { upsert: true },
      )
      .catch((err) => this.logger.warn('Failed to record grading PDF failure', err));
  }

  private expiryDate(): Date {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + this.config.retentionDays);
    return expiresAt;
  }
}
