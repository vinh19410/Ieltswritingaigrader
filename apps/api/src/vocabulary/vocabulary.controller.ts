import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { VocabularyService } from './vocabulary.service';
import { vocabularyLookupRequestSchema, type VocabularyLookupResponse } from '@writebuddy/contracts';

@Controller('vocabulary')
export class VocabularyController {
  constructor(private readonly vocabularyService: VocabularyService) {}

  @Post('lookup')
  async lookup(@Body() body: unknown): Promise<VocabularyLookupResponse> {
    const parsed = vocabularyLookupRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten().fieldErrors);
    }

    const { word, direction } = parsed.data;
    return this.vocabularyService.lookup(word, direction);
  }
}
