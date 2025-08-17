import { Controller, Get, Query, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';
import { UrlsService } from '../urls/urls.service';
import { DateRangeEnum } from '../common/enums/date-range.enum';
import { Request } from 'express';
import { getClientIp } from '../urls/utils';

@Controller('api/v1/urls')
export class AnalyticsController {
  private redis: IORedis;

  constructor(
    private readonly config: ConfigService,
    private readonly urlsService: UrlsService,
  ) {
    const host =
      this.config.get<string>('REDIS_HOST') ??
      (process.env.DOCKER ? 'redis' : 'localhost');
    const port = Number(this.config.get<number>('REDIS_PORT') ?? 6379);
    this.redis = new IORedis({ host, port, lazyConnect: false });
  }

  @Get('top')
  async top(
    @Req() req: Request,
    @Query('range') range: DateRangeTypes = 'all',
    @Query('limit') limitStr?: string,
  ) {
    const limit = Math.max(
      1,
      Math.min(parseInt(limitStr ?? '10', 10) || 10, 100),
    );
    const ip = getClientIp(req) || 'unknown-ip';
    let key: string;
    let slugs: string[] = [];

    console.log(`Fetching top URLs for range: ${range}, limit: ${limit}`);

    if (range === DateRangeEnum.All) {
      key = `url:popular:all`;
      slugs = await this.redis.zrevrange(key, 0, limit - 1);
    } else if (range === DateRangeEnum.Today) {
      const today = new Date().toISOString().slice(0, 10);
      key = `url:popular:${today}`;
      slugs = await this.redis.zrevrange(key, 0, limit - 1);
    } else {
      // 7d: union the last 7 daily keys into a temp key with short TTL
      const keys: string[] = [];
      const now = new Date();
      for (let i = 0; i < 7; i++) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const day = d.toISOString().slice(0, 10);
        keys.push(`url:popular:${day}`);
      }
      const tmpKey = `tmp:url:popular:7d:${Date.now()}:${Math.random().toString(36).slice(2)}`;
      // weights all 1; aggregate SUM
      await this.redis.zunionstore(
        tmpKey,
        keys.length,
        ...keys,
        'AGGREGATE',
        'SUM',
      );
      await this.redis.expire(tmpKey, 10); // keep for 10s
      slugs = await this.redis.zrevrange(tmpKey, 0, limit - 1);
      key = tmpKey;
    }

    if (slugs.length === 0) return [];

    // Enrich with URL + counts in one go
    const pipeline = this.redis.multi();
    for (const slug of slugs) pipeline.zscore(key, slug);
    const scores = (await pipeline.exec())?.map(([, s]) => Number(s)) ?? [];

    // Fetch URL rows (adjust to your schema)
    const rows = await this.urlsService.findUrlsBySlugs(slugs, ip);
    const bySlug = new Map(rows.map((r: any) => [r.slug, r]));

    return slugs
      .map((_slug, i) => ({
        slug: _slug,
        url: bySlug.get(_slug)?.targetUrl ?? null,
        hits_in_range: scores[i] || 0,
        hits_total: bySlug.get(_slug)?.hits ?? null,
        createdAt: bySlug.get(_slug)?.createdAt ?? null,
      }))
      .filter((item) => item.url !== null);
  }
}
