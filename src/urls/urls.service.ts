import {
  Injectable,
  Inject,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';

import { Url } from './entities/url.entity';
import { UrlHitDaily } from './entities/url-hit-daily.entity';
import { UrlHitEvent } from './entities/url-hit-event.entity';

import {
  CACHE_KEY,
  MAX_GENERATE_RETRIES,
  SLUG_LEN,
} from '../common/constants/url.constants';
import {
  isFriendlySlug,
  isReservedSlug,
  randomSlug,
  normalizeHttpUrl,
  ttlMs,
} from '../common/utils/url.utils';
import { ResolvedUrl } from '../common/types/url.types';
import { IncrementCountersTypes } from '../common/types/increment-counters.types';

@Injectable()
export class UrlsService {
  private readonly logger = new Logger(UrlsService.name);

  constructor(
    @InjectRepository(Url) private readonly urls: Repository<Url>,
    @InjectRepository(UrlHitDaily)
    private readonly urlHitDaily: Repository<UrlHitDaily>,
    @InjectRepository(UrlHitEvent)
    private readonly urlHitEvent: Repository<UrlHitEvent>,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly config: ConfigService,
  ) {}

  /**
   * Creates a short URL with a custom or auto-generated slug.
   */
  async create(targetUrl: string, ip: string, customSlug?: string) {
    let normalized: string;

    try {
      normalized = normalizeHttpUrl(targetUrl);
    } catch (err) {
      throw new BadRequestException(err?.message || 'Invalid URL');
    }

    let slug = customSlug;
    if (slug) {
      const trimmedSlug = slug.trim();

      if (!isFriendlySlug(trimmedSlug)) {
        throw new BadRequestException(
          `Custom slug must be exactly ${SLUG_LEN} friendly characters`,
        );
      }
      if (isReservedSlug(trimmedSlug)) {
        this.logger.warn(`Attempted to use reserved slug: '${trimmedSlug}'`);
        throw new BadRequestException('Custom slug is reserved');
      }
      const exists = await this.urls.exist({ where: { slug: trimmedSlug } });
      if (exists) {
        throw new BadRequestException('Custom slug already in use');
      }
    } else {
      const allocated = false;
      for (let attempt = 0; attempt < MAX_GENERATE_RETRIES; attempt++) {
        slug = randomSlug();
        if (isReservedSlug(slug)) continue;

        try {
          const row = await this.urls.save(
            this.urls.create({ slug, targetUrl: normalized, createdBy: ip }),
          );
          await this.primeCache(slug, row);
          return row;
        } catch (e: any) {
          if (e?.code === '23505') {
            this.logger.warn(
              `Collision detected for slug: '${slug}' on attempt ${attempt + 1}. Retrying...`,
            );
            continue;
          }
          this.logger.error(`Error saving URL: ${e?.message}`, e?.stack);
          throw e;
        }
      }
      if (!allocated) {
        throw new InternalServerErrorException(
          'Could not allocate a unique slug after multiple retries',
        );
      }
    }

    if (slug) {
      try {
        const row = await this.urls.save(
          this.urls.create({ slug, targetUrl: normalized, createdBy: ip }),
        );
        await this.primeCache(slug, row);
        return row;
      } catch (err) {
        this.logger.error(
          `Error saving custom URL: ${err?.message}`,
          err?.stack,
        );
        throw err;
      }
    }

    throw new InternalServerErrorException(
      'An unexpected error occurred during URL creation.',
    );
  }

  /**
   * Resolves a slug to its target URL, using cache first.
   */
  async resolve(slug: string): Promise<ResolvedUrl> {
    if (!isFriendlySlug(slug)) {
      await this.cache.set(CACHE_KEY.miss(slug), 1, ttlMs(30));
      throw new NotFoundException('Not found');
    }
    if (await this.cache.get(CACHE_KEY.miss(slug))) {
      throw new NotFoundException('Not found');
    }

    const cached = await this.cache.get<ResolvedUrl>(CACHE_KEY.data(slug));
    if (cached) return cached;

    const row = await this.urls.findOne({
      where: { slug, isActive: true },
      select: { id: true, targetUrl: true } as any,
    });

    if (!row?.targetUrl) {
      await this.cache.set(CACHE_KEY.miss(slug), 1, ttlMs(30));
      throw new NotFoundException('Not found');
    }

    const result: ResolvedUrl = { id: String(row.id), url: row.targetUrl };
    await this.cache.set(
      CACHE_KEY.data(slug),
      result,
      ttlMs(this.cacheTtlSec()),
    );
    return result;
  }

  /**
   * Increment URL hit counters transactionally and idempotently.
   */
  async incrementCountersIdempotent(
    data: IncrementCountersTypes,
  ): Promise<boolean> {
    try {
      const { slug, day, eventId } = data;
      const url = await this.urls.findOne({
        where: { slug, isActive: true },
        select: { id: true, targetUrl: true },
      });
      this.logger.debug(
        `Incrementing counters for slug: ${slug}, day: ${day}, eventId: ${eventId}`,
      );
      if (!url) {
        this.logger.warn(`URL not found for slug: ${slug}. Cannot increment.`);
        return false;
      }
      const urlId = url.id;
      const rows = await this.urls.query<AppliedRow[]>(
        `
                WITH evt AS (
                  INSERT INTO "url_hit_event" ("eventId","urlId","day")
                  VALUES ($1, $2, $3::date)
                  ON CONFLICT ("eventId") DO NOTHING
                  RETURNING 1
                ),
                total AS (
                  UPDATE "urls"
                     SET "hits" = COALESCE("hits",0) + 1
                   WHERE "id" = $2
                     AND EXISTS (SELECT 1 FROM evt)
                  RETURNING 1
                ),
                daily AS (
                  INSERT INTO "url_hit_daily" ("urlId","day","hits")
                       SELECT $2, $3::date, 1
                    WHERE EXISTS (SELECT 1 FROM evt)
                  ON CONFLICT ("urlId","day")
                    DO UPDATE SET "hits" = "url_hit_daily"."hits" + 1
                    WHERE EXISTS (SELECT 1 FROM evt)
                  RETURNING 1
                )
                SELECT EXISTS (SELECT 1 FROM evt) AS applied;
                `,
        [eventId, urlId, day],
      );
      return !!rows?.[0]?.applied;
    } catch (err) {
      this.logger.error(
        'Error incrementing counters:',
        err?.message,
        err?.stack,
      );
      throw new InternalServerErrorException('Failed to increment counters');
    }
  }

  /**
   * Retrieves all active URLs.
   */
  async findUrls(ip: string): Promise<Url[]> {
    return this.urls.find({
      where: { isActive: true, createdBy: ip },
      order: { createdAt: 'desc' },
    });
  }

  /**
   * Retrieves a list of URLs by a set of slugs.
   */
  async findUrlsBySlugs(slugs: string[], ip: string): Promise<Url[]> {
    if (!slugs.length) return [];
    return this.urls.find({
      where: { slug: In(slugs), isActive: true, createdBy: ip },
    });
  }

  private cacheTtlSec(): number {
    return parseInt(this.config.get<string>('URL_CACHE_TTL', '300'), 10);
  }

  private async primeCache(slug: string, row: Url) {
    await this.cache.set(
      CACHE_KEY.data(slug),
      { id: String(row.id), url: row.targetUrl },
      ttlMs(this.cacheTtlSec()),
    );
  }
}
