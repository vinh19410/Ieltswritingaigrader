import {
  Global,
  Module,
  OnModuleDestroy,
  Inject,
  Logger,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongoClient, Db } from 'mongodb';
import { databaseConfig } from '../config/database-config';
import { MONGO_CLIENT, MONGO_DB } from './database.constants';
import { EnsureIndexesService } from './ensure-indexes.service';

@Global()
@Module({
  imports: [ConfigModule.forFeature(databaseConfig)],
  providers: [
    {
      provide: MONGO_CLIENT,
      useFactory: async (configService: ConfigService): Promise<MongoClient> => {
        const uri = configService.getOrThrow<string>('database.uri');
        const appName = configService.get<string>('database.appName');
        const timeoutMs = configService.get<number>('database.serverSelectionTimeoutMs');

        const client = new MongoClient(uri, {
          appName,
          serverSelectionTimeoutMS: timeoutMs,
        });
        await client.connect();
        Logger.log('MongoDB connected', 'DatabaseModule');
        return client;
      },
      inject: [ConfigService],
    },
    {
      provide: MONGO_DB,
      useFactory: (client: MongoClient, configService: ConfigService): Db => {
        const dbName = configService.getOrThrow<string>('database.dbName');
        return client.db(dbName);
      },
      inject: [MONGO_CLIENT, ConfigService],
    },
    EnsureIndexesService,
  ],
  exports: [MONGO_CLIENT, MONGO_DB],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(MONGO_CLIENT) private readonly client: MongoClient) {}

  async onModuleDestroy(): Promise<void> {
    await this.client.close();
    Logger.log('MongoDB disconnected', 'DatabaseModule');
  }
}
