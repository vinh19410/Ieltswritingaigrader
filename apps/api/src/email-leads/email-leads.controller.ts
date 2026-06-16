import { Controller, Post, Body, BadRequestException, HttpCode, HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import { EmailLeadsService } from './email-leads.service';

const emailLeadSchema = z.object({
  email: z.string().email(),
  source: z.enum(['post_grading', 'quota_blocked', 'landing_page']),
});

@Controller('email-leads')
export class EmailLeadsController {
  constructor(private readonly emailLeadsService: EmailLeadsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown): Promise<{ success: true }> {
    const parsed = emailLeadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ message: 'Invalid request', issues: parsed.error.flatten() });
    }
    return this.emailLeadsService.upsert(parsed.data.email, parsed.data.source);
  }
}
