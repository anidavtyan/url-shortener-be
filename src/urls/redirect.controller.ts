import {
  Controller,
  Get,
  Header,
  Logger,
  Param,
  Redirect,
  Req,
  NotFoundException,
} from '@nestjs/common';
import { UrlsService } from '../urls/urls.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Request } from 'express';
import { AnalyticsJobEnum } from '../common/enums/analytics-job.enum';
import { getClientIp } from './utils';

@Controller()
export class RedirectController {
  private readonly logger = new Logger(RedirectController.name);

  constructor(
    private readonly urlsService: UrlsService,
    @InjectQueue('analytics') private readonly analyticsQueue: Queue,
  ) {}

  /**
   * Resolves a short URL and redirects the user.
   */
  @Get(':slug')
  @Redirect()
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async go(@Param('slug') slug: string, @Req() req: Request) {
    let urlRecord;
    try {
      urlRecord = await this.urlsService.resolve(slug);
    } catch (err) {
      this.logger.warn(
        `Redirect failed for slug: '${slug}': ${(err as Error).message}}`,
      );
      throw new NotFoundException(`URL with slug '${slug}' not found.`);
    }

    const ip = getClientIp(req) || 'unknown-ip';
    const nowMs = Date.now();
    const secondBucket = Math.floor(nowMs / 1000);
    const eventId = `${urlRecord.id}:${ip}:${secondBucket}`;

    try {
      await this.analyticsQueue.add(
        AnalyticsJobEnum.TrackVisit,
        { eventId, urlId: urlRecord.id, slug, ts: nowMs },
        {
          jobId: eventId,
          attempts: 1,
          removeOnComplete: true,
          removeOnFail: { age: 86_400, count: 1_000 },
        },
      );
    } catch (err) {
      this.logger.warn(
        `Failed to enqueue analytics job for slug '${slug}': ${(err as Error).message}`,
      );
    }

    return { statusCode: 302, url: urlRecord?.url };
  }
}
