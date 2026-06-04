import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { DatabaseModule } from '../database/database.module';
import { LeaderboardController } from './leaderboard.controller';
import { LeaderboardService } from './leaderboard.service';
import { LeaderboardCacheService, LEADERBOARD_REDIS } from './leaderboard-cache.service';

function parseRedisUrl(url: string) {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: parseInt(parsed.port || '6379', 10),
    password: parsed.password || undefined,
    username: parsed.username || undefined,
    tls: parsed.protocol === 'rediss:' ? {} : undefined,
  };
}

@Module({
  imports: [DatabaseModule],
  controllers: [LeaderboardController],
  providers: [
    LeaderboardService,
    LeaderboardCacheService,
    {
      provide: LEADERBOARD_REDIS,
      useFactory: (configService: ConfigService) => {
        const redisUrl = configService.get<string>('REDIS_URL', 'redis://localhost:6379');
        return new Redis(parseRedisUrl(redisUrl));
      },
      inject: [ConfigService],
    },
  ],
})
export class LeaderboardModule {}
