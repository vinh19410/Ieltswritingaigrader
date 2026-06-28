import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';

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
  imports: [
    BullModule.forRootAsync({
      useFactory: (configService: ConfigService) => {
        const redisUrl = configService.get<string>(
          'REDIS_URL',
          'redis://localhost:6379',
        );
        return {
          connection: parseRedisUrl(redisUrl),
          defaultJobOptions: {
            removeOnComplete: { count: 50 },  // keep last 50 completed jobs per queue
            removeOnFail: { count: 100 },     // keep last 100 failed jobs for debugging
          },
        };
      },
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      { name: 'grading' },
      { name: 'expire-orders' },
      { name: 'subscription-lifecycle' },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
