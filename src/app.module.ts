import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { redisStore } from 'cache-manager-redis-store';

import { DatabaseProviderModule } from './database/database.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { HealthModule } from './health/health.module';
import { UrlsModule } from './urls/urls.module';

@Module({
  imports: [
    // Global configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // BullMQ (ioredis under the hood)
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const host =
          config.get<string>('REDIS_HOST') ??
          (process.env.DOCKER ? 'redis' : 'localhost');
        const port = Number(config.get<number>('REDIS_PORT') ?? 6379);
        return {
          connection: { host, port }, // ioredis options
        };
      },
    }),

    // Cache (cache-manager v5 + redis store)
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const host =
          config.get<string>('REDIS_HOST') ??
          (process.env.DOCKER ? 'redis' : 'localhost');
        const port = Number(config.get<number>('REDIS_PORT') ?? 6379);

        return {
          store: await redisStore({
            socket: { host, port },
            ttl: 24 * 60 * 60 * 1000, // 1 day (ms)
          }),
        };
      },
    }),

    // Feature modules
    DatabaseProviderModule,
    AnalyticsModule,
    HealthModule,
    UrlsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
