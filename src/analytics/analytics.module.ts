import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AnalyticsProcessor } from './analytics.processor';
import { ConfigModule } from '@nestjs/config';
import { UrlsModule } from '../urls/urls.module';
import { AnalyticsController } from './analytics.controller';

@Module({
  imports: [
    ConfigModule,
    UrlsModule,
    BullModule.registerQueue({
      name: 'analytics',
      defaultJobOptions: {
        attempts: 3,
        // remove completed quickly, but keep last up to 1k or 60s
        removeOnComplete: { age: 60, count: 1000 },
        // keep failed for a day for debugging
        removeOnFail: { age: 24 * 3600, count: 1000 },
      },
    }),
  ],
  providers: [AnalyticsProcessor],
  controllers: [AnalyticsController],
})
export class AnalyticsModule {}
