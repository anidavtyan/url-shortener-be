import { Processor, WorkerHost } from '@nestjs/bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, Job } from 'bullmq';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';
import { UrlsService } from '../urls/urls.service';
import { AnalyticsJobEnum } from '../common/enums/analytics-job.enum';

@Processor('analytics')
@Injectable()
export class AnalyticsProcessor extends WorkerHost {
  private redis: IORedis;

  constructor(
    private readonly config: ConfigService,
    private readonly urlsService: UrlsService,
    @InjectQueue('analytics') private readonly analyticsQueue: Queue,
  ) {
    super();
    const host = this.config.get<string>('REDIS_HOST') ?? 'localhost';
    const port = Number(this.config.get<number>('REDIS_PORT') ?? 6379);
    this.redis = new IORedis({ host, port, lazyConnect: false });
  }

  async process(job: Job) {
    if (job.name === AnalyticsJobEnum.TrackVisit) {
      const { slug } = job.data as { slug: string; ts?: number };

      // Redis leaderboards
      const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
      const allKey = `url:popular:all`;
      const dayKey = `url:popular:${today}`;

      const applied = await this.urlsService.incrementCountersIdempotent({
        slug,
        day: today,
        eventId: job.data.eventId,
      });
      if (!applied) {
        // duplicate/retry → do nothing; return so job completes without side-effects
        return { ok: true, deduped: true };
      }

      // Atomically bump both zsets and set TTL on daily key
      const pipeline = this.redis.multi();
      pipeline.zincrby(allKey, 1, slug);
      pipeline.zincrby(dayKey, 1, slug);
      pipeline.expire(dayKey, 8 * 24 * 3600); // keep 8 days
      await pipeline.exec();

      await job.remove();
      return { ok: true };
    }
  }
}
