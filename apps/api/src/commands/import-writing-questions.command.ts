import { Command, CommandRunner, Option } from 'nest-commander';
import { Inject } from '@nestjs/common';
import { MongoClient } from 'mongodb';
import { ConfigService } from '@nestjs/config';
import { MONGO_CLIENT } from '../database/database.constants';
import { runWritingQuestionImport } from '../writing-question-importer/run-writing-question-import';
import { createWritingQuestionRepository } from '../writing-question-importer/writing-question-repository';
import type {
  WritingQuestionImportConfig,
  WritingQuestionImportIssue,
  WritingQuestionImportSummary,
} from '../writing-question-importer/writing-question-import-schema';

interface ImportOptions {
  input: string;
  apply?: boolean;
  source?: string;
  collection?: string;
}

@Command({ name: 'import', description: 'Import writing questions from JSON file' })
export class ImportWritingQuestionsCommand extends CommandRunner {
  constructor(
    @Inject(MONGO_CLIENT) private readonly client: MongoClient,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  async run(_passedParams: string[], options: ImportOptions): Promise<void> {
    const config: WritingQuestionImportConfig = {
      appName: 'ielts-writing-question-importer',
      collectionName: options.collection ?? 'writing_questions',
      dbName: this.configService.getOrThrow<string>('MONGODB_DB_NAME'),
      mongoUri: this.configService.getOrThrow<string>('MONGODB_URI'),
      serverSelectionTimeoutMs: 10000,
    };

    const repository = createWritingQuestionRepository(this.client, config);

    const result = await runWritingQuestionImport({
      apply: options.apply ?? false,
      config,
      inputPath: options.input,
      repository,
      sourceName: options.source ?? 'cli-import',
    });

    this.printSummary(result.summary, config.dbName, config.collectionName);
    this.printIssues(result.issues);
  }

  @Option({ flags: '-i, --input <path>', description: 'Input JSON file path', required: true })
  parseInput(val: string): string {
    return val;
  }

  @Option({ flags: '-a, --apply', description: 'Apply changes (default: dry-run)' })
  parseApply(): boolean {
    return true;
  }

  @Option({ flags: '-s, --source <name>', description: 'Source name for records' })
  parseSource(val: string): string {
    return val;
  }

  @Option({ flags: '-c, --collection <name>', description: 'MongoDB collection name' })
  parseCollection(val: string): string {
    return val;
  }

  private printSummary(summary: WritingQuestionImportSummary, dbName: string, collectionName: string): void {
    console.log(`mode=${summary.mode}`);
    console.log(`database=${dbName}`);
    console.log(`collection=${collectionName}`);
    console.log(`read=${summary.read}`);
    console.log(`valid=${summary.valid}`);
    console.log(`invalid=${summary.invalid}`);
    console.log(`duplicateInFile=${summary.duplicateInFile}`);
    console.log(`skipped=${summary.skipped}`);

    if (summary.mode === 'apply') {
      console.log(`inserted=${summary.inserted}`);
      console.log(`updated=${summary.updated}`);
      return;
    }

    console.log(`wouldInsert=${summary.wouldInsert}`);
    console.log(`wouldUpdate=${summary.wouldUpdate}`);
  }

  private printIssues(issues: WritingQuestionImportIssue[]): void {
    if (issues.length === 0) return;

    console.error('validationIssues=');
    for (const issue of issues.slice(0, 5)) {
      const prefix = issue.index === undefined ? 'file' : `record[${issue.index}]`;
      console.error(`- ${prefix}.${issue.path}: ${issue.message}`);
    }
  }
}
