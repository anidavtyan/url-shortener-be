import {
  Controller,
  Post,
  Get,
  Body,
  ConflictException,
  Logger,
  Req,
} from '@nestjs/common';
import { UrlsService } from './urls.service';
import { CreateShortUrlDto } from './dto/create-short-url.dto';
import { ConfigService } from '@nestjs/config';
import { UrlRecord } from '../common/interfaces/url-record.interface';
import { getClientIp } from './utils';
import { Request } from 'express';

@Controller('api/v1/urls')
export class UrlsController {
  private readonly logger = new Logger(UrlsController.name);
  constructor(
    private readonly urlsService: UrlsService,
    private readonly configService: ConfigService,
  ) {}

  @Post('/shorten')
  async create(
    @Body() dto: CreateShortUrlDto,
    @Req() req: Request,
  ): Promise<{ slug: string; shortUrl: string }> {
    const { url, customSlug } = dto;

    try {
      const ip = getClientIp(req) || 'unknown-ip';
      this.logger.log(`Short url created by: ${ip}`);
      const row = await this.urlsService.create(url, ip, customSlug);
      const baseUrl =
        this.configService.get<string>('FRONTEND_URL') ||
        'http://localhost:3000';
      const shortUrl = `${baseUrl.replace(/\/+$/, '')}/${row.slug}`;
      return { slug: row.slug, shortUrl };
    } catch (err) {
      if (err instanceof ConflictException) {
        this.logger.warn(
          `Conflict: Custom slug '${customSlug}' is already in use.`,
        );
        throw new ConflictException('Custom slug already in use');
      }
      this.logger.error(`Create failed: ${err?.message}`, err?.stack);
      throw err;
    }
  }

  @Get('/all')
  async list(@Req() req: Request): Promise<UrlRecord[]> {
    try {
      const ip = getClientIp(req) || 'unknown-ip';
      this.logger.log(`List requested by: ${ip}`);
      return this.urlsService.findUrls(ip);
    } catch (err) {
      this.logger.error(`Get list failed: ${err?.message}`, err?.stack);
      throw err;
    }
  }
}
