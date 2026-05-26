import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get('health')
  getHealth() {
    return { ok: true, service: 'ielts-writing-ai-grader-api' };
  }
}
