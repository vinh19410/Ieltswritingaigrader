import { Controller, Get, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from './database/database.constants';

@Controller()
export class AppController {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  @Get('health')
  async getHealth() {
    let mongo = 'disconnected';
    try {
      await this.db.command({ ping: 1 });
      mongo = 'connected';
    } catch {}

    return {
      ok: true,
      service: 'ielts-writing-ai-grader-api',
      mongo,
      uptime: Math.floor(process.uptime()),
    };
  }
}
