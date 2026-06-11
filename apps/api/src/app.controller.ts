import { readFileSync } from 'fs';
import { join } from 'path';
import { Controller, Get, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from './database/database.constants';

let pkgVersion = '0.0.0';
try {
  pkgVersion = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8')).version;
} catch {}

@Controller()
export class AppController {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  @Get('version')
  getVersion() {
    return {
      version: process.env.APP_VERSION ?? pkgVersion,
      buildAt: process.env.BUILD_AT ?? null,
    };
  }

  @Get('health')
  async getHealth() {
    let mongo = 'disconnected';
    try {
      await this.db.command({ ping: 1 });
      mongo = 'connected';
    } catch {}

    return {
      ok: true,
      service: 'writebuddy-api',
      mongo,
      uptime: Math.floor(process.uptime()),
    };
  }
}
