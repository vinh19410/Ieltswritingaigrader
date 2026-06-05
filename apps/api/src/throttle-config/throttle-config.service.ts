import { Injectable, Inject, Logger, OnModuleInit } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';

export interface ThrottleConfig {
  plan: string;
  instantLimit: number;
  dailySoftCap: number;
  cooldownMinutes: number;
  enabled: boolean;
}

const DEFAULT_CONFIG: ThrottleConfig = {
  plan: 'premium',
  instantLimit: 8,
  dailySoftCap: 20,
  cooldownMinutes: 3,
  enabled: true,
};

const CACHE_TTL_MS = 60_000;

@Injectable()
export class ThrottleConfigService implements OnModuleInit {
  private readonly logger = new Logger(ThrottleConfigService.name);
  private readonly collection;
  private cachedConfig: ThrottleConfig | null = null;
  private cacheTimestamp = 0;

  constructor(@Inject(MONGO_DB) private readonly db: Db) {
    this.collection = this.db.collection('throttle_config');
  }

  async onModuleInit(): Promise<void> {
    await this.ensureDefaults();
  }

  async getConfig(): Promise<ThrottleConfig> {
    if (this.cachedConfig && Date.now() - this.cacheTimestamp < CACHE_TTL_MS) {
      return this.cachedConfig;
    }

    const doc = await this.collection.findOne({ plan: 'premium' });
    if (doc) {
      this.cachedConfig = {
        plan: doc.plan as string,
        instantLimit: doc.instantLimit as number,
        dailySoftCap: doc.dailySoftCap as number,
        cooldownMinutes: doc.cooldownMinutes as number,
        enabled: doc.enabled as boolean,
      };
    } else {
      this.cachedConfig = { ...DEFAULT_CONFIG };
    }

    this.cacheTimestamp = Date.now();
    return this.cachedConfig;
  }

  private async ensureDefaults(): Promise<void> {
    const existing = await this.collection.findOne({ plan: 'premium' });
    if (!existing) {
      await this.collection.insertOne({
        ...DEFAULT_CONFIG,
        updatedAt: new Date(),
      });
      this.logger.log('Inserted default throttle config');
    }
  }
}
