import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { Url } from './entities/url.entity';
import { UrlHitDaily } from './entities/url-hit-daily.entity';
import { UrlHitEvent } from './entities/url-hit-event.entity';
import { UrlsService } from './urls.service';
import { UrlsController } from './urls.controller';
import { RedirectController } from './redirect.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Url, UrlHitDaily, UrlHitEvent]),
    BullModule.registerQueue({
      name: process.env.ANALYTICS_QUEUE_NAME || 'analytics',
    }),
  ],
  controllers: [UrlsController, RedirectController],
  providers: [UrlsService],
  exports: [UrlsService],
})
export class UrlsModule {}
