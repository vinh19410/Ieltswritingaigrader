import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Db, ObjectId } from 'mongodb'
import OpenAI from 'openai'
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service'
import { MONGO_DB } from '../database/database.constants'
import {
  createGradingOpenAiClient,
  resolveModelForTask,
} from '../grading/grading-openai-runtime'
import {
  resolveQuestionVisualContentIdentity,
  type QuestionVisualContentIdentity,
  type QuestionVisualContentResolver,
} from '../grading/question-visual-content-identity'
import {
  describeAttemptFailure,
  runValidatedWritingGeneration,
} from '../ielts-writing-framework/validated-writing-generation'
import {
  MISSING_TASK1_VISUAL_MESSAGE,
  VISUAL_INVENTORY_SCHEMA_VERSION,
  isCurrentTask1VisualInventory,
  parseVisualInventoryModelOutput,
  type Task1InventoryQuestion,
  type Task1VisualInventory,
} from './task1-visual-inventory'
import {
  questionFilter,
  type WritingSurfaceGenerationOptions,
} from './writing-surface-generation-options'

export interface Task1InventoryQuestionDoc extends Task1InventoryQuestion {
  _id: ObjectId
}

const MAX_COMPLETION_TOKENS = 2000

const VISION_SYSTEM_PROMPT = [
  'Transcribe every visible label on this IELTS Task 1 visual.',
  'Return JSON: visualType (no-change|changes-over-time|map|process), features[{label, change, position?, timePoint?, from?, to?}], notes?.',
  'change must be appear|disappear|convert|unchanged.',
  'Copy labels verbatim. Do not invent features (no warehouse/kiln/visitor centre/car park unless that text is on the image).',
  'Do not invent numbers or percentages. Features must be specific, not generic (building/area/place).',
].join(' ')

@Injectable()
export class Task1VisualInventoryService {
  private readonly openai: OpenAI
  private readonly model: string
  private readonly inFlight = new Map<string, Promise<Task1VisualInventory>>()
  resolveVisualContent: QuestionVisualContentResolver = resolveQuestionVisualContentIdentity

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY')
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required')
    }
    this.openai = createGradingOpenAiClient({
      apiKey,
      baseURL: this.configService.get<string>('OPENAI_BASE_URL'),
    })
    this.model = resolveModelForTask('task1', this.configService)
  }

  async getOrGenerate(
    question: Task1InventoryQuestionDoc,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<Task1VisualInventory> {
    if (question.task !== 'task1') {
      throw new Error('Task 1 visual inventory is only available for task1 questions')
    }

    const key = question._id.toString()
    const existing = this.inFlight.get(key)
    if (existing && !options?.force) return existing
    if (existing && options?.force) await existing.catch(() => undefined)

    const promise = this.generateUncached(question, options).finally(() => {
      if (this.inFlight.get(key) === promise) this.inFlight.delete(key)
    })
    this.inFlight.set(key, promise)
    return promise
  }

  private async generateUncached(
    question: Task1InventoryQuestionDoc,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<Task1VisualInventory> {
    const visual = await this.fetchVisual(question.imageUrl)
    const cached = question.visualInventory
    if (
      cached
      && cached.version === VISUAL_INVENTORY_SCHEMA_VERSION
      && cached.imageContentHash === visual.contentHash
    ) {
      if (cached.imageUrl === visual.url) return cached
      return this.persistInventory(question, { ...cached, imageUrl: visual.url }, options)
    }

    const generated = await this.generateFromVisual(question, visual, options)
    return this.persistInventory(question, generated, options)
  }

  private async fetchVisual(imageUrl: string | undefined): Promise<QuestionVisualContentIdentity> {
    if (!imageUrl) throw new Error(MISSING_TASK1_VISUAL_MESSAGE)
    const visual = await this.resolveVisualContent(imageUrl, {
      configuredHosts: this.configService.get<string>('SAMPLE_ESSAY_IMAGE_HOSTS'),
      defaultHosts: ['cms.youpass.vn'],
      r2PublicUrl: this.configService.get<string>('R2_PUBLIC_URL'),
    })
    if (!visual) throw new Error(MISSING_TASK1_VISUAL_MESSAGE)
    return visual
  }

  private async generateFromVisual(
    question: Task1InventoryQuestionDoc,
    visual: QuestionVisualContentIdentity,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<Task1VisualInventory> {
    const userId = options?.operatorUserId ?? 'system'
    const responses = new Map<'initial' | 'repair', OpenAI.Chat.Completions.ChatCompletion>()

    const { value } = await runValidatedWritingGeneration({
      callModel: async ({ attemptKind, previousIssues }) => {
        const repair = attemptKind === 'repair' && previousIssues.length > 0
          ? `\nRepair these issues: ${previousIssues.join(', ')}.`
          : ''
        const response = await this.openai.chat.completions.create({
          model: this.model,
          messages: [
            { role: 'system', content: VISION_SYSTEM_PROMPT },
            {
              role: 'user',
              content: [
                { type: 'text', text: `Question: ${question.task}${repair}` },
                { type: 'image_url', image_url: { url: visual.dataUrl } },
              ],
            },
          ],
          max_completion_tokens: MAX_COMPLETION_TOKENS,
          response_format: { type: 'json_object' },
        })
        responses.set(attemptKind, response)
        return response.choices[0]?.message?.content ?? ''
      },
      validate: (text) => parseVisualInventoryModelOutput(text),
      onAttempt: async (event) => {
        const response = responses.get(event.attemptKind)
        await this.aiUsageLogService.logUsageAsync({
          userId,
          type: 'task1_visual_inventory',
          referenceId: question._id,
          model: this.model,
          promptTokens: response?.usage?.prompt_tokens ?? 0,
          completionTokens: response?.usage?.completion_tokens ?? 0,
          totalTokens: response?.usage?.total_tokens ?? 0,
          latencyMs: event.latencyMs,
          success: event.validationOutcome === 'valid',
          error: event.validationOutcome === 'valid'
            ? undefined
            : describeAttemptFailure(event).slice(0, 300),
        })
      },
    })

    return {
      ...value,
      imageContentHash: visual.contentHash,
      imageUrl: visual.url,
      generatedAt: new Date(),
      version: VISUAL_INVENTORY_SCHEMA_VERSION,
    }
  }

  private async persistInventory(
    question: Task1InventoryQuestionDoc,
    inventory: Task1VisualInventory,
    options?: WritingSurfaceGenerationOptions,
  ): Promise<Task1VisualInventory> {
    const collection = this.db.collection('writing_questions')
    const start = question.visualInventory
    const writeFilter: Record<string, unknown> = {
      ...questionFilter(question._id, options),
      ...(question.imageUrl !== undefined ? { imageUrl: question.imageUrl } : {}),
      $or: start
        ? [{
            'visualInventory.imageContentHash': start.imageContentHash,
            'visualInventory.generatedAt': start.generatedAt,
          }]
        : [{ visualInventory: { $exists: false } }, { visualInventory: null }],
    }

    const writeResult = await collection.updateOne(writeFilter, {
      $set: { visualInventory: inventory },
    })
    if (writeResult.matchedCount === 1) return inventory

    const latest = await collection.findOne(questionFilter(question._id, options)) as Task1InventoryQuestionDoc | null
    if (latest && isCurrentTask1VisualInventory(latest) && latest.visualInventory) {
      return latest.visualInventory
    }
    throw new Error('Question source changed during generation')
  }
}
