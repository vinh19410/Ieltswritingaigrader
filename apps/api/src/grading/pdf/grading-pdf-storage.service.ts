import { DeleteObjectsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GradingPdfConfig,
  missingGradingPdfConfigKeys,
} from '../../config/grading-pdf-config';
import { buildGradingPdfPublicUrl, isValidGradingPdfObjectKey } from './grading-pdf-object-key';

@Injectable()
export class GradingPdfStorageService {
  private readonly logger = new Logger(GradingPdfStorageService.name);
  private readonly config: GradingPdfConfig;
  private readonly missingKeys: string[];
  private client: S3Client | null = null;

  constructor(configService: ConfigService) {
    this.config = configService.getOrThrow<GradingPdfConfig>('gradingPdf');
    this.missingKeys = missingGradingPdfConfigKeys(this.config);

    if (this.missingKeys.length && this.missingKeys.length < 5) {
      this.logger.error(
        `Server grading PDF is disabled because of partial configuration. Missing: ${this.missingKeys.join(', ')}`,
      );
    }
  }

  /** The web app falls back to its client renderer whenever this is false. */
  isEnabled(): boolean {
    return this.missingKeys.length === 0;
  }

  async upload(objectKey: string, bytes: Buffer): Promise<string> {
    if (!this.isEnabled()) {
      throw new Error('Server grading PDF is not configured');
    }
    if (!isValidGradingPdfObjectKey(objectKey)) {
      throw new Error(`Refusing to upload to an unexpected object key: ${objectKey}`);
    }

    await this.getClient().send(
      new PutObjectCommand({
        Bucket: this.config.bucketName,
        Key: objectKey,
        Body: bytes,
        ContentType: 'application/pdf',
      }),
    );

    return buildGradingPdfPublicUrl(this.config.publicUrl!, objectKey);
  }

  async deleteMany(objectKeys: string[]): Promise<void> {
    if (!objectKeys.length || !this.isEnabled()) return;

    await this.getClient().send(
      new DeleteObjectsCommand({
        Bucket: this.config.bucketName,
        Delete: { Objects: objectKeys.map((Key) => ({ Key })) },
      }),
    );
  }

  private getClient(): S3Client {
    this.client ??= new S3Client({
      region: 'auto',
      endpoint: `https://${this.config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: this.config.accessKeyId!,
        secretAccessKey: this.config.secretAccessKey!,
      },
    });
    return this.client;
  }
}
