import { readFileSync } from 'fs';
import { join } from 'path';
import { Controller, Get, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from './database/database.constants';

function readPackageVersion(): string {
  const packageJsonPaths = [
    join(__dirname, '../package.json'),
    join(__dirname, '../../package.json'),
  ];

  for (const packageJsonPath of packageJsonPaths) {
    try {
      const parsedPackageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as { version?: unknown };
      if (typeof parsedPackageJson.version === 'string') {
        return parsedPackageJson.version;
      }
    } catch {}
  }

  return '0.0.0';
}

const pkgVersion = readPackageVersion();

@Controller()
export class AppController {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  @Get('version')
  getVersion() {
    return {
      service: 'writebuddy-api',
      version: process.env.APP_VERSION ?? pkgVersion,
      buildAt: process.env.BUILD_AT ?? null,
      commit: process.env.GIT_SHA ?? null,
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
      checkedAt: new Date().toISOString(),
    };
  }
}
